# POS Cashier Sessions — Update 5.4

## Scope

Update 5.4 adds cashier shift opening, live session reconciliation, and controlled shift closing to the existing POS workflow.

## Session lifecycle

- A cashier opens a session with an active cash account and an opening cash float.
- PostgreSQL enforces at most one `OPEN` session per cashier with a partial unique index. A cashier cannot bypass the rule by issuing concurrent open requests.
- Each completed POS sale is linked to the cashier's active session in the same database transaction as the sale, payment, inventory issue, and journal entry.
- Checkout locks the open session row before it proceeds. Closing locks the same row, so a checkout cannot be committed against a session that has already closed.
- An idempotent retry of a previously completed sale still returns that sale after the session has closed.
- Closing records expected cash, actual counted cash, the signed difference (`countedCash - expectedCash`), closing time, closer, and optional notes.

## Session totals

The session summary reports sale count and sales total, collected total, and collected amounts/counts grouped by payment method. Expected cash is calculated as:

`opening float + POS receipts deposited into the session's selected cash account`

This is intentionally tied to the selected cash account. Card and bank-transfer collections remain visible in payment-method totals but do not increase the cash drawer's expected balance unless their cash movement is explicitly recorded in that cash account.

## Permissions and endpoints

- `GET /api/pos/session` — requires `pos.access`; returns the signed-in cashier's active session and eligible cash-account labels.
- `POST /api/pos/session/open` — requires `pos.shifts.manage`.
- `POST /api/pos/session/close` — requires `pos.shifts.manage`.
- `POST /api/pos/checkout` still requires `pos.sales.create`, and now rejects new sales without an open cashier session.

The existing `pos.shifts.manage` permission and cashier-role assignment are reused; no permission seed change is needed.

## Accounting boundary

Opening float and shift closing are operational controls. They do not create a journal entry or a cash movement. Every sale's revenue, collection, COGS, inventory reduction, and related journal entry continue to be posted by Update 5.3. Shift close only records reconciliation results and audit history; it does not repost sales.

## Current boundaries

- Cash refunds, cash paid-outs, and non-sale cash movements are not yet included in session reconciliation; those flows are outside Update 5.4.
- Session history and a cross-cashier shift management screen are not included. The cashier can view and manage their own active session.
- The session cash account is selected at opening. Cash tender during that session must use that same account; bank accounts remain available for card and transfer tenders.
- Historical POS sales created before this migration retain a null `cashierSessionId` and are not backfilled into sessions.
