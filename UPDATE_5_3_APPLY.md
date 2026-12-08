# Nasq Update 5.3 — POS Checkout & Payment

Extract this ZIP into the `nasq-retail` project root and allow files to replace matching paths.

## Apply database changes

Run these commands before opening the POS checkout screen:

```powershell
npm run db:validate
npm run db:migrate:dev
npm run db:generate
```

The migration adds POS sale records and immutable line snapshots, links each completed sale to its cash receipt, and adds the `POS_SALE` source to the journal and cash movement enums. It does not add packages.

For a deployed database, apply the committed migration with `npm run db:migrate` instead of `npm run db:migrate:dev`.

## Scope

The checkout records the sale, collection movement, posted double-entry journal, stock issue, inventory reduction, and audit events inside one database transaction. Any failure rolls back the complete transaction. The cashier-facing response does not expose unit cost, total cost, or journal details.

This update does not include cashier shifts, split tender, change calculation, customer accounts, sales history, receipt printing, returns, or exchanges.

## Verification commands

Run the focused tests first, then the complete checks. Build must run before Playwright because the configured Playwright web server uses `next start` and therefore tests the production build.

```powershell
npx vitest run --config vitest.config.ts tests/unit/pos-checkout-validation.test.ts tests/unit/pos-cart.test.ts tests/unit/pos-catalog-validation.test.ts tests/unit/dashboard-navigation.test.ts --maxWorkers=1 --no-file-parallelism

npm run test:integration -- tests/integration/pos-checkout.test.ts tests/integration/pos-catalog.test.ts --maxWorkers=1 --no-file-parallelism

npm run lint

npm run typecheck

npm run test:unit -- --maxWorkers=1 --no-file-parallelism

npm run test:integration -- --maxWorkers=1 --no-file-parallelism

npm run build

npx playwright test tests/e2e/pos-interface.spec.ts --workers=1 --reporter=list
```
