# Update 3.4 – Purchasing

## Apply

1. Back up the PostgreSQL database.
2. Extract this ZIP into the project root and replace the included files.
3. Use Node.js 24 (the project engine is `>=24.0.0 <25`).
4. Apply and generate the Prisma client:

```bash
npm run db:validate
npm run db:migrate
npm run db:generate
```

5. Run the quality checks:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```

## Included behavior

- Purchase invoices are created as drafts. Draft creation does not change inventory balances or supplier balances.
- Approval freezes invoice lines and posts one invoice entry to the supplier ledger.
- Payments are appended to the purchase payment history and supplier ledger; overpayments are rejected.
- Goods are received through one or more receipt documents. Each receipt updates the inventory balance and writes an inbound stock movement in the same database transaction.
- Receipt quantities are bounded by the remaining quantity on each invoice line. Invoice status moves from `APPROVED` to `PARTIALLY_RECEIVED` and then `RECEIVED`.
- Receipt and payment history is append-only. The purchase invoice line items cannot be changed after approval.

## Scope note

This update does not calculate moving weighted average cost or update the product's cost basis. Cost calculation is a separate following update (3.5) in the approved project brief.
