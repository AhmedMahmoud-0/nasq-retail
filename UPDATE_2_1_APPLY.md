# Update 2.1 — Categories

## Apply

1. Stop the running Next.js development server.
2. Take a backup of the `nasq_retail` database before applying the migration.
3. Extract this patch into the existing `nasq-retail` project root.
4. Merge the folders and replace the listed files when prompted.
5. Do not change `.env`, `DATABASE_URL`, package dependencies, or local PostgreSQL credentials.
6. Run the commands below from the project root in the listed order.

## Commands

```powershell
npm run db:validate
npm run db:migrate
npm run db:generate
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```

`db:migrate` applies the new `Category` table, indexes, self-referencing foreign key, and database integrity checks. It does not delete or reset existing data. No seed command is required and no sample categories are inserted.

## Files in this patch

- `prisma/schema.prisma` — Category model and self-relation.
- `prisma/migrations/20261201200000_add_categories/migration.sql` — category table, image fields, indexes, and parent foreign key.
- `src/modules/catalog/` — category validation, management use-cases, shared types, and image signature validation.
- `src/app/api/admin/categories/` — permission-protected list/create/update/image APIs.
- `src/app/api/catalog/categories/[categoryId]/image/route.ts` — public category-image response.
- `src/app/dashboard/categories/page.tsx` and `src/components/catalog/categories-management.tsx` — Arabic RTL administration UI.
- `src/modules/users/navigation.ts` and `src/components/layout/dashboard-shell.tsx` — Admin navigation entry.
- `tests/` — validation, integration, and end-to-end coverage.
- `docs/catalog-categories.md` — hierarchy, storage, and security notes.

## Important boundaries

- No products, product variants, stock, or POS workflows are added in this update.
- No physical category deletion is provided; use active/inactive status.
- Category image bytes are stored in PostgreSQL for this bounded scope. Reassess shared media storage before implementing product images in Update 2.2.
- Cashier can keep `catalog.view` but does not receive `catalog.manage`.
