# Update 2.3 — Fix 01: Product Variants Navigation

## Root cause

The Update 2.3 archive added the variants management page but omitted the corresponding navigation link from the product cards in `ProductsManagement`. As a result, the E2E test could see the product card but could not find its `المتغيرات` link.

## Apply

1. Stop the development server and any running Playwright process.
2. Extract this ZIP into the project root (`nasq-retail`).
3. Replace `src/components/catalog/products-management.tsx`.
4. No database migration, Prisma generation, environment change, or seed operation is required.

## Verification

Run:

```bash
npm run lint
npm run typecheck
npm run test:e2e
```

The existing `tests/e2e/variants.spec.ts` covers the product-card navigation and the full variant workflow. The build executed by `npm run test:e2e` must include this updated component.
