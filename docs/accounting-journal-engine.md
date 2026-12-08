# Accounting Journal Engine — Update 4.2

## Scope

This update establishes the double-entry journal engine described by the project master brief:

- `JournalEntry` and `JournalEntryLine` records.
- Debit/credit validation before posting.
- Automatic journal posting from approved opening balances and approved purchasing/receipt transactions.
- Reversal entries for correcting manual posted entries.
- Duplicate-source protection and immutable posted journal history.

Payments and cash/bank receipts are intentionally deferred to Update 4.3. This update does not create cash payment journals for `PurchasePayment` records.

## Posting rules

### Manual journals

1. A user with `finance.manage` creates or edits a draft.
2. Each line must contain exactly one positive side: debit or credit.
3. Drafts may be unbalanced, but posting is rejected unless there are at least two lines, the total debit equals the total credit, and the total is greater than zero.
4. Posting revalidates that each account is an active detail account, stores account-code/name snapshots, records the posting actor/time, and writes an audit record.
5. Posted entries cannot be edited. A manual posted entry can be corrected by creating a reversal entry with debit and credit swapped; the original remains in the journal with `REVERSED` status.

### Automatic source journals

- Finalized opening balances: debit/credit lines are posted using the effective date and currency of the opening-balance set.
- Approved purchase invoice: debit `INVENTORY_TRANSIT` and credit `SUPPLIERS` for the invoice total.
- Purchase receipt: debit `INVENTORY` and credit `INVENTORY_TRANSIT` for the received cost.

Each source is protected by a unique `(sourceType, sourceId)` key and posted inside the same database transaction as the source operation. New purchase invoices snapshot the business currency at creation. Pre-update invoices remain without a currency snapshot and cannot be approved or receive additional goods automatically; reconcile/re-enter those legacy documents as part of cutover. Automatic journals cannot be reversed directly from the journal screen, because doing so without reversing the source document would make the journal disagree with supplier or inventory subledgers. Correct the originating document where a source correction workflow exists, or use a separately documented adjustment entry.

## Currency lock

The business currency is a single accounting currency in this release. Once a journal (including a draft), purchase document, or an opening-balance set is finalized or at least one opening-balance line exists, the business currency cannot be changed through general settings. This prevents mixed-currency balances from being combined without a conversion workflow.

## Historical cutover

- If opening balances were finalized before this update, the migration creates the corresponding posted opening-balance journal from the finalized set, finalizer, effective date, currency and immutable lines.
- If opening balances are finalized after this update, the journal is created in the same transaction as finalization.
- Existing purchase invoices and receipts created before this update are **not** automatically backfilled. Their historical currency and any missing historical landed-cost snapshots are not reliably recoverable from the pre-engine records. Their `currencyCode` remains `NULL`; old draft invoices cannot be approved and old approved invoices cannot receive further goods until they are reconciled/re-entered through the cutover process. Reconcile historical balances as part of the approved opening-balance cutover; new purchase approvals and receipts are journalized automatically.

## Access

- `finance.view`: view journal entries and the journal page/API.
- `finance.manage`: create/edit drafts, post balanced entries, and reverse eligible manual posted entries.

## Verification

Run database validation/migrations/generation, lint, typecheck, unit, integration, and E2E tests using the project's supported Node.js 24 runtime. The relevant integration tests cover opening balance posting, purchase invoice/receipt posting, currency locking, unbalanced-post rejection, one-time source posting, and reversal behavior.
