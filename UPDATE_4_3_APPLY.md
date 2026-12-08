# Update 4.3 – Payments & Cash

## Apply

1. Make a backup of the PostgreSQL database.
2. Stop the development server.
3. Extract this ZIP into the project root (`nasq-retail`) and allow the included files to replace their existing counterparts.
4. Use Node.js `>=24.0.0 <25.0.0`.
5. Run the commands below in order.

```bash
npm run db:validate
npm run db:migrate
npm run db:generate
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```

## Migration

The migration is additive apart from converting `PurchasePayment.method` from the old enum to `VARCHAR(32)` so it can reference configurable payment-method codes:

`20261203130000_finance_cash_management`

It creates the cash/bank account register, payment-method registry, and cash-movement ledger; adds journal source types for supplier payments and manual cash movements; and seeds the default cash/bank accounts using the system mappings already configured in the Chart of Accounts.

Do not run `db:migrate:dev` against a database containing real records for this update. Use the existing `db:migrate` deploy command after backing up the database.

## First-use checklist

- Confirm the business currency is configured in Business Settings.
- Review the seeded default cash and bank accounts and their Chart of Accounts mappings.
- Enter accurate opening balances through the already-approved opening-balance workflow; do not simulate opening balances as revenue.
- Review the seeded payment methods and set the reference requirement appropriate to each method.
- Supplier payments now require an active cash/bank account and an active payment method. Historical approved invoices without a saved currency are blocked from payment until their currency is reconciled; the engine never posts an empty currency code.
- A payment cannot make a cash/bank account balance negative. A non-zero account cannot be deactivated; settle or transfer its funds through the approved workflow first.

## Notes

- Cash/bank balances come from posted journal entries, not an independent stored balance.
- Manual entries cannot directly post to cash/bank accounts; use the receipts/payments page.
- Supplier payments generate the supplier ledger entry, cash movement, and journal entry atomically.
- Transfers between cash/bank accounts, POS receipts, and operating expenses are outside this update's scope.
