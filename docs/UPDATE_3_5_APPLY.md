# Update 3.5 — Cost Calculation

1. Back up the PostgreSQL database.
2. Extract this ZIP into the project root and replace the included files.
3. Use the project's required Node.js 24 runtime.
4. Apply and verify the migration and generated Prisma Client:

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

Migration: `20261203001000_add_weighted_average_costing`.

The migration adds nullable historic cost snapshots and the moving average to inventory balances. Existing positive stock is intentionally left unvalued when its original cost cannot be reliably reconstructed. The inventory dashboard identifies those quantities and does not include them in the priced inventory-value subtotal.

See `docs/inventory-costing.md` for the calculation policy, landed-cost allocation, reversal behavior, and later POS/Accounting integration contract.
