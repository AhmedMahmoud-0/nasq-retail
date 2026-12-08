# Update 3.1 — Warehouse

## Scope

- Reuse the active primary branch and primary warehouse created by the Phase 1 initial setup.
- Persist one inventory balance per `(warehouseId, variantId)`.
- Expose On-hand, Reserved, Available, and a configurable minimum quantity per Variant in the primary warehouse.
- Flag positive Available quantities at or below a configured minimum as low stock; zero Available is shown separately as out of stock.
- Enforce non-negative quantities and `Reserved <= On-hand` at the PostgreSQL layer.
- Restrict read and management operations with the existing `inventory.view` and `inventory.manage` permissions.
- Audit minimum-quantity changes.

## Quantity semantics

`Available = On-hand - Reserved`. Available is calculated on read and is not persisted as a second mutable value. Quantities use `DECIMAL(12,3)`.

New or not-yet-balanced variants are presented as zero balances. Existing variants receive zero balance rows during migration when the primary warehouse already exists. Runtime reads also safely treat a missing balance row as zero, which covers a first-run database where the initial warehouse is seeded after migrations.

The UI only edits the minimum quantity. It intentionally does not let users type an On-hand or Reserved value: quantity changes must be represented by stock movements/reservations in the dependent updates, beginning with Update 3.2.

## Boundaries

- This update does not add StockMovement, adjustment, supplier, purchasing, valuation, or COGS models.
- Reconciliation of balances against the immutable Stock Ledger is intentionally completed once Update 3.2 introduces StockMovement. This update verifies the balance arithmetic, zero-balance behavior, and database invariants; it does not claim ledger reconciliation before that ledger exists.
- It does not create a notification center. Low-stock and out-of-stock alerts are surfaced on the warehouse screen; the wider Notifications & Audit update belongs to Phase 7.
- V1 currently seeds one primary branch and one primary warehouse. Multi-warehouse administration is not introduced here.
