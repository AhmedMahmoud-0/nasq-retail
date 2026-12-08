# Nasq — Phase 5 / Update 5.2: POS Sales Cart

## Scope

Update 5.2 replaces the temporary selection list from Update 5.1 with an in-page POS sales cart. It remains a pre-checkout cart: it does not create a sale, collect a payment, reserve inventory, decrement stock, post accounting entries, or open/close a cashier shift.

## Cart behavior

- Selecting the same product variant more than once increments one existing cart line rather than creating duplicates.
- Each cart line keeps the product and variant identifiers, SKU, selected attributes, the catalog unit-price snapshot, and the available whole-unit quantity observed when it was added.
- Quantity is an integer and cannot be lower than one or exceed the available whole-unit quantity.
- A line can be removed independently; the full cart can be cleared.
- Each line supports a percentage discount from 0% through 100%, rounded to two decimal places. Discount values are validated in the cart domain module.
- Line subtotals, line discounts, line totals, cart subtotal, total discounts, net cart total, number of distinct lines, and total units are calculated from integer minor currency units to avoid binary floating-point currency drift.
- Barcode scans use the same add/increment behavior as product and variant selection.
- The cart is held in page memory. Refreshing or leaving the POS page clears it; persistence belongs with the sale lifecycle in a later update.

## Inventory and pricing boundaries

- The available quantity shown in the cart is a snapshot from the POS catalog at the time the variant was added. This update does not reserve that stock.
- The cart's displayed amount is a client-side estimate based on the unit price returned by the POS catalog. Update 5.3 must re-read and validate variant activity, current price, and available quantity on the server before finalizing any sale.
- Cart calculations do not expose or use purchase cost / moving-average cost.

## UI

- The left-side desktop panel is now titled **سلة البيع** and contains cart lines, quantity controls, line discount controls, and an order summary.
- The responsive mobile sheet and floating cart trigger display the total unit count.
- The interface remains Arabic-only, RTL, and uses the approved Nasq warm-minimal tokens.

## No database or dependency changes

No Prisma schema, migration, package dependency, seed-data, or API endpoint change is required for this in-memory cart update.
