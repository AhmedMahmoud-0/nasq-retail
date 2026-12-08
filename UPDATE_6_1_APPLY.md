# Nasq — Update 6.1: Storefront UI

## Apply

1. Back up the current project folder.
2. Extract this ZIP into the project root (`nasq-retail`), preserving the folder paths and allowing the included files to replace existing files.
3. No database migration is required. Do not run `db:migrate` for this update.
4. Keep the existing `.env` and database as they are.

The update replaces the public landing page at `/` with the storefront homepage. Staff administration remains under `/dashboard`.

## Files included

- Storefront server read model and currency formatter.
- Shared storefront header, footer, layout, product card/grid, catalog filters, and product details.
- Public homepage, shop page, category page, and product page.
- Home/storefront end-to-end tests and currency-formatting unit tests.
- `docs/storefront-ui.md` implementation notes and scope boundaries.

## Commands

Run these from the project root, in order:

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:integration
npm run build
npx playwright test tests/e2e/home.spec.ts tests/e2e/storefront.spec.ts --workers=1 --reporter=list
```

The e2e tests use the configured local PostgreSQL database and an active primary warehouse/branch. Ensure the normal test database is available before running Playwright. The test-created category, product, variant, and inventory balance are deleted in the test cleanup.

## Phase boundary

This update is read-only storefront UI. Customer accounts (6.2), persistent cart (6.3), checkout (6.4), order management (6.5), and store administration (6.6) remain separate updates. The add-to-cart control gives a clear notice and does not persist cart data yet.
