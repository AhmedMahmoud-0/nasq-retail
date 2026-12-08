# Financial Reports — Update 4.5

## Scope

This update adds the report calculation layer and a read-only finance reports API. It does not add or redesign report screens; the UI must follow the approved Nasq UI/UX reference when the report screens are implemented.

Implemented reports:

- General Ledger: account balances before the selected period, period debit/credit, closing balances, and transaction-level lines when `accountId` is supplied.
- Trial Balance: opening debit/credit, period debit/credit, closing debit/credit, difference, and a balanced flag.
- Profit & Loss: period revenue, expense, and net result from posted journal lines.
- Cash Flow: receipts and payments from the cash movement subledger, with opening and closing balances reconciled to the linked cash/bank ledger accounts.
- Supplier Balances: supplier opening balances, invoices, payments, closing balances, and reconciliation to the mapped suppliers control account when configured.
- Inventory Valuation: current on-hand/reserved/available quantities and values calculated from each warehouse/variant's saved moving-average unit cost, with optional reconciliation to the mapped inventory control account.

## API

`GET /api/admin/finance/reports`

The caller must have the existing `finance.view` permission. The endpoint returns `Cache-Control: no-store`.

Supported `type` values:

- `general-ledger`
- `trial-balance`
- `profit-loss`
- `cash-flow`
- `supplier-balances`
- `inventory-valuation`

Date-based reports accept inclusive `from` and `to` values in `YYYY-MM-DD` format. The service translates the inclusive end date into an exclusive next-day boundary to avoid excluding entries later on the end date. When omitted, the date range defaults to the current UTC calendar month through the current UTC date.

Only `general-ledger` accepts `accountId`. When an account is selected, the response includes chronological journal lines and a running balance for that account. Without `accountId`, the response includes account summaries and omits transaction-level lines to avoid returning an unbounded ledger across every account.

Inventory valuation is a current snapshot and does not use the supplied date range. The report returns its exact `asOf` timestamp.

## Accounting rules

- Only journal entries with status `POSTED` or `REVERSED` are included. `DRAFT` entries are excluded.
- Reversed source entries remain in the ledger history alongside their posted reversal entries. Their combined debit/credit effect nets to zero without erasing the original audit trail.
- Monetary calculations use Prisma Decimal values; floating-point arithmetic is not used for report totals.
- Supplier balances are calculated from the append-only supplier ledger: approved invoices less recorded payments. When the `SUPPLIERS` system mapping exists, the total is reconciled against that control account.
- Cash flow movement totals use the cash movement records. Opening and closing balances are independently read from the corresponding cash/bank chart accounts so discrepancies remain visible rather than being hidden.
- Inventory value is calculated per positive stock balance as on-hand quantity multiplied by the stored moving-average unit cost, then rounded to two currency decimals at line level. If any positive stock line has no recorded moving-average cost, the report leaves `totalValue` and the inventory reconciliation difference as `null`; it does not assume zero cost.

## Known dependencies and limitations

- Customer balances are not available yet. The current schema has no customer entity or customer receivables subledger, and no posted sales/receivable workflow. Do not derive customer balances from order totals or payment records before those sources are implemented.
- COGS is not separately classified yet. The current workflow has no posted sales cost transaction and no dedicated COGS system-account mapping. Generic stock `ISSUE` movements are not necessarily sales, so they must not be treated as COGS.
- The P&L currently reports revenue and expense account activity as classified in the Chart of Accounts. It explicitly marks `cogsSeparated: false` until POS and online sales posting are implemented.
- Historical inventory valuation is not available. `InventoryBalance` stores the current balance and current moving-average cost, not a historical valuation snapshot for arbitrary past dates.
- If an inventory line has positive on-hand quantity but no moving-average cost, the report identifies the unvalued line and does not present a misleading total valuation.

These dependencies should be revisited after the sales/customer workflows in Phases 5 and 6 are implemented. They are not silently approximated in this update.

## Database impact

No Prisma schema change or migration is included in Update 4.5. The update reads the models and system-account mappings introduced by earlier phases. Do not run `prisma migrate dev`, `prisma db push`, or a database reset for this patch.
