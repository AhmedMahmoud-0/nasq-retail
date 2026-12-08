# Nasq — Phase 5 / Update 5.1: POS Interface

## Scope

Update 5.1 introduces the cashier-facing POS workspace and a read-only catalog endpoint. It is an interface and product-discovery update only; it does not create sales, collect payments, mutate stock, open shifts, or expose POS sales history.

## User interface

- Arabic-only RTL workspace under `/dashboard/pos`.
- Desktop-first layout: product discovery on the right and a temporary selected-items panel on the left.
- Responsive tablet and mobile behavior, including a mobile selection sheet.
- Search by product name or SKU, active-category browsing, paged product results, and USB barcode readers that type into the search field and send Enter.
- Variant picker shows attributes, SKU, price, and available quantity. Variants with no available stock are disabled.
- A product with no stock variant cannot be selected because inventory balances are tracked per `ProductVariant` in the current data model. Create a variant and receive stock before POS selection.
- The selected-items panel is temporary in 5.1. It is not the transactional sales cart and is not persisted.

## Server routes and authorization

- `GET /api/pos/catalog` requires `pos.access` and returns a minimal POS catalog DTO.
- `GET /api/pos/catalog/products/[productId]/images/[imageId]` requires `pos.access` and serves images for active products in active categories, including active products not published to the online store.
- The existing administrator product-management APIs remain protected by `catalog.manage`; the cashier UI does not reuse those routes.
- Stock availability is calculated from the primary warehouse as `onHand - reserved`.
- Purchase cost and moving-average valuation fields are not included in the POS catalog response.

## Deferred to later POS updates

- Update 5.2: transactional sales cart behavior and quantity/discount controls.
- Update 5.3: checkout, payment, sale confirmation, invoice and stock/accounting posting.
- Update 5.4: cashier shifts, cash drawer movements and shift reconciliation.
- Update 5.5: POS sales history and invoice details.

## No schema/dependency changes

No Prisma schema, migration, package dependency, package script, or database seed change is required for Update 5.1.
