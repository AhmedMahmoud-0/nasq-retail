# Update 3.1 — Warehouse

## Before applying

- Apply this patch to the current `nasq-retail` project after the successful Phase 2 / Update 2.4 tests.
- Keep the existing `.env` and database connection settings. Do not replace environment files.
- Use Node.js `24.22.3` as pinned by `.node-version` / `.nvmrc`.
- Back up the development/test database before applying the migration.

## Apply

1. Extract the ZIP into the project root and preserve the folder structure.
2. Allow the included files to be added or replaced.
3. Run the following commands in order:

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

`npm run test:e2e` builds the production application before Playwright runs. The integration and E2E tests use the configured test database; make sure `DATABASE_URL` points to the development/test database, not production.

Do not run `npm run db:seed` as part of this update. The primary branch and warehouse were created in Phase 1 and are reused here.

## What this update adds

- A warehouse/variant inventory balance record with `DECIMAL(12,3)` quantities.
- PostgreSQL constraints for non-negative On-hand, Reserved and minimum quantities, and `Reserved <= On-hand`.
- Primary warehouse balance listing with calculated `Available = On-hand - Reserved`.
- Low-stock and out-of-stock classification based on each Variant's configured minimum quantity.
- Minimum-quantity management protected by the existing `inventory.manage` permission and recorded in Audit Log.
- Read-only inventory access protected by the existing `inventory.view` permission.

The screen deliberately does not allow manual edits to On-hand or Reserved. Those quantities must change through traceable stock movements and reservation flows. Update 3.2 introduces the Stock Ledger and movement operations; the final reconciliation of balances against that ledger is therefore completed after Update 3.2, not claimed by this update alone.

## Files in this patch

- `prisma/schema.prisma`
- `prisma/migrations/20261202180000_add_inventory_balances/migration.sql`
- `src/modules/inventory/inventory-calculations.ts`
- `src/modules/inventory/inventory-validation.ts`
- `src/modules/inventory/inventory-management.ts`
- `src/app/api/admin/inventory/route.ts`
- `src/app/api/admin/inventory/balances/[variantId]/route.ts`
- `src/app/dashboard/inventory/page.tsx`
- `src/components/inventory/warehouse-inventory.tsx`
- `src/modules/users/navigation.ts`
- `src/components/layout/dashboard-shell.tsx`
- `src/app/dashboard/page.tsx`
- `tests/unit/inventory-calculations.test.ts`
- `tests/unit/inventory-validation.test.ts`
- `tests/unit/dashboard-navigation.test.ts`
- `tests/integration/inventory.test.ts`
- `tests/e2e/inventory.spec.ts`
- `tests/e2e/dashboard-layout.spec.ts`
- `docs/inventory-warehouse.md`
