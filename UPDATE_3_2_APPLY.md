# Update 3.2 – Stock Movements

## Apply

1. Back up the development PostgreSQL database.
2. Extract this ZIP at the project root (`nasq-retail`) and preserve the folder paths.
3. Do not replace `.env` and do not run Seed.
4. Run the commands below in order with Node.js 24.22.3.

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

`npm run test:e2e` runs the production build before Playwright.

## What this update adds

- Stock receipt, issue, and positive/negative stocktake adjustment.
- Mandatory reason, reference, authenticated actor snapshot, and timestamp.
- Balance update plus ledger insert and audit log in a single database transaction.
- `SELECT ... FOR UPDATE` per warehouse/variant balance to serialize concurrent changes.
- No issue or downward adjustment below zero or below reserved quantity.
- Append-only StockMovement table enforced by a PostgreSQL trigger; corrections use a linked reversal row and an original movement can be reversed only once.
- Opening ledger rows for pre-existing positive on-hand balances.
- Admin UI for recording and reversing movements and a latest-100 movement ledger.
- Unit, integration, and E2E coverage for validation, reconciliation, reversals, insufficient stock, concurrent issues, immutability, and cashier denial.

No additional permission key is introduced. The existing `inventory.view` and `inventory.manage` permissions are reused.
