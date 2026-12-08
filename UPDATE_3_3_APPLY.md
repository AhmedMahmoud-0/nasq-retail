# Update 3.3 — Suppliers

## Files

- `prisma/schema.prisma`
- `prisma/migrations/20261202233000_add_suppliers/migration.sql`
- `src/modules/suppliers/validation.ts`
- `src/modules/suppliers/suppliers.ts`
- `src/modules/users/permissions.ts`
- `src/modules/users/navigation.ts`
- `src/server`-integrated API routes under `src/app/api/admin/suppliers/`
- `src/app/dashboard/suppliers/page.tsx`
- `src/components/suppliers/suppliers-management.tsx`
- Supplier unit, integration, and Playwright tests
- `docs/suppliers.md`

## Apply

1. Extract this ZIP into the project root and replace matching files.
2. Keep the existing `.env` and confirm `DATABASE_URL` points to the intended PostgreSQL database.
3. Run the commands below in order.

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

The migration adds the Suppliers and SupplierLedgerEntry tables and grants `suppliers.view` / `suppliers.manage` to Admin. The supplier account ledger is ready for the purchase invoice and payment postings that will be implemented in Update 3.4. Supplier creation and management do not alter warehouse balances.
