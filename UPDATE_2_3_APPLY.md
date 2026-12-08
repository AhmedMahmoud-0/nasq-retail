# Update 2.3 — Variants | Apply Instructions

## Prerequisite

Apply this patch over the project after:

- Phase 1 is complete, including Fix 05 for the authentication/rate-limit E2E setup.
- Update 2.1 — Categories is applied and its tests pass.
- Update 2.2 — Product Management is applied, including Fix 01 for the Prisma image byte type.

Use Node.js 24.x as specified by `.nvmrc` and `package.json`.

## Apply the patch

1. Stop the development server and any running Playwright process.
2. Extract the ZIP into the project root (`nasq-retail`).
3. Replace the listed files when prompted.
4. Do not replace `.env`, `package.json`, `package-lock.json`, or local database credentials.
5. Do not run the seed script; no seed changes are required.

## Database update

Run these commands from the project root, in order:

```bash
npm run db:validate
npm run db:migrate
npm run db:generate
```

This applies `20261202170000_add_product_variants` after the existing products migration and regenerates Prisma Client for `Attribute`, `AttributeValue`, `ProductVariant`, and `VariantAttributeValue`.

The migration adds catalog attributes and product variants. It does not add stock balances, warehouse movements, purchases, POS sales, or online orders; those belong to later phases.

## Verification

Run these commands:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```

The integration and E2E suites use the configured PostgreSQL test database and create temporary records that are cleaned up afterward.

## Update 2.3 acceptance scope

- Create reusable attributes such as color and size, each with one or more values.
- Add new values to an existing attribute without duplicating existing values.
- Select one to four attributes for a product and generate the Cartesian product of the selected values.
- Limit a generation request to 200 combinations; reject invalid, inactive, or cross-attribute value IDs. The demo bounds the catalog to 30 reusable attributes, 60 values per attribute, and 30 values per single creation/addition operation.
- Generate a unique SKU automatically for every variant. SKU uniqueness is enforced by PostgreSQL.
- Keep barcode optional; when supplied, it must be unique across variants.
- Support an optional variant-specific selling-price override using `DECIMAL(12,2)`; an empty override uses the product base price.
- Activate or deactivate a variant without deleting its record.
- Make repeated generation idempotent: existing combinations are retained and not duplicated.
- Record attribute, value, variant generation, and variant updates in `AuditLog`.
- Reuse `catalog.manage`; Cashier and Customer cannot access variant administration APIs or pages.
- Keep a product's attribute dimensions consistent after its first variant is generated. Existing attribute values may be expanded, but adding/removing an attribute dimension after generation is rejected so variants cannot become a mixture of different dimensions.

## Explicit boundaries

This update does not implement inventory balances, stock reservations, purchases, POS checkout, customer storefront selection, or barcode-scanner integration. Variants establish the catalog data model that those later phases will consume.
