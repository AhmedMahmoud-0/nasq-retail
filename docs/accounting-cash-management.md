# Accounting Cash & Bank Management (Update 4.3)

## Scope

This update delivers the cash and bank account register, configurable payment methods, receipts and payments, supplier-invoice payments, and the journal postings that accompany those movements. It does not include operating-expense workflows (Update 4.4), sales/POS collection workflows (Phase 5), or transfers between cash/bank accounts.

## Source of truth for balances

A `FinanceCashAccount` is a user-facing register linked one-to-one to a debit-normal detail `ChartAccount` of type `ASSET`. The account balance is derived from posted `JournalEntryLine` rows (`debit - credit`); it is not stored as an independently mutable balance. This prevents the treasury register from drifting away from the General Ledger.

Cash and bank accounts must use debit-normal asset accounts. The service rejects any other mapping. A cash/bank account with a non-zero posted balance cannot be deactivated. Changing the default cash/bank account also synchronizes the `CASH` / `BANK` system-account mapping, so the chart mapping cannot drift away from the active default register. The existing default account must be replaced by another active account of the same type before it can be deactivated.

## Receipts and payments

A manual cash movement selects:

- Direction: receipt or payment.
- Active cash/bank account.
- Active payment method (and a reference if the method requires one).
- Active detail counter-account, which cannot itself be another cash/bank account.
- Amount, date, reference, and notes.

The movement and its posted double-entry journal are created in a single database transaction. Receipts debit cash/bank and credit the counter-account; payments debit the counter-account and credit cash/bank. A payment is rejected when it exceeds the selected account's posted balance. The account row is locked before checking the balance, serializing concurrent outflows against the same account.

Direct manual journal entries are not allowed to touch a linked cash/bank account. Cash movements must be recorded through the receipt/payment register so the ledger and movement register remain aligned.

## Supplier payments

A payment against an approved purchase invoice creates, in one transaction:

1. The immutable `PurchasePayment` record.
2. The supplier subledger payment entry.
3. The immutable `CashMovement` record linked to the payment, purchase invoice, supplier, payment method, and cash/bank account.
4. A posted journal entry that debits the mapped suppliers payable account and credits the selected cash/bank account.

Multiple payments may be recorded against an invoice while the total does not exceed its remaining balance. The cash/bank balance is checked before posting; failures roll back all four records.

## Payment methods

Payment methods are configurable records (`FinancePaymentMethod`). Codes are normalized to uppercase. A method can require a transaction/receipt reference. At least one active payment method must remain available. The migration seeds `CASH`, `BANK_TRANSFER`, `CARD`, and `OTHER`.

## Permissions and routes

- `finance.view`: view cash/bank accounts, payment methods, and movement history.
- `finance.manage`: create/update accounts and payment methods; record receipts/payments; register supplier payments.

Pages:

- `/dashboard/finance/cash-accounts`
- `/dashboard/finance/cash-movements`

APIs:

- `/api/admin/finance/cash-accounts`
- `/api/admin/finance/cash-accounts/[accountId]`
- `/api/admin/finance/payment-methods`
- `/api/admin/finance/payment-methods/[methodId]`
- `/api/admin/finance/cash-movements`

## Migration and compatibility

Migration `20261203130000_finance_cash_management` creates the cash/bank and payment-method registers, creates the immutable cash-movement table, adds the related journal source types, converts `PurchasePayment.method` from the old enum to a string payment-method code, and seeds the default cash/bank accounts from the `CASH` and `BANK` account-system mappings.

The register requires a configured business currency before recording a movement. Supplier payments use the currency saved on their purchase invoice; historical approved invoices with a missing currency are rejected until reconciled rather than generating a movement with an empty currency code. Existing payment methods (`CASH`, `BANK_TRANSFER`, `CARD`, `OTHER`) are retained as strings and matched to the seeded method codes.
