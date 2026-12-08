# Update 2.2 — Product Management | Apply Instructions

## Before applying

- This patch is for the project after Update 2.1 (Categories) and Fix 05.
- Extract the ZIP into the project root and replace files when prompted.
- Do not replace `.env`, `package.json`, `package-lock.json`, or the existing local database connection settings.
- Use Node.js 24.x as specified by `.nvmrc` and `package.json`.

## Database update

Run these commands from the project root, in this order:

```bash
npm run db:validate
npm run db:migrate
npm run db:generate
```

`db:migrate` applies the new `20261202150000_add_products` migration. `db:generate` regenerates the Prisma Client so TypeScript and Next.js can use the new Product and ProductImage models.

No seed command is required. Existing users, roles, categories, and category records are preserved.

## Verification

Run:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```

`npm run test:e2e` runs the production build before Playwright. The integration and E2E tests use the configured local PostgreSQL database and create temporary test records that they clean up afterward.

## Update 2.2 acceptance scope

- Create and edit product name, optional description, category, and base price.
- Upload and remove PNG, JPEG, and WebP images (up to five images per product, 3 MiB each).
- Activate/deactivate without physically deleting the product.
- Publish/unpublish independently; public image access requires an active product, published state, and active category.
- Keep product slug stable when its name changes.
- Keep product and image changes in the audit log.
- Deny Cashier and Customer access to product administration.

## Not included in this update

Variants, size/color attributes, SKU, barcode, inventory balances, purchases, POS sales, and the customer storefront remain outside Update 2.2 and must not be treated as implemented by this patch.
