# Stock Movements (Update 3.2)

## Scope

- Record stock receipts, issues, and inventory adjustments for the active primary warehouse.
- Require a reason, a document/reference, an authenticated actor, and a timestamp for every manually created movement.
- Update `InventoryBalance.onHand` and append its ledger row in the same database transaction.
- Preserve the original movement. Corrections are new reversal rows linked to the original movement; each original movement may be reversed once.
- Keep the ledger append-only at the database level; direct updates and deletes are rejected by a PostgreSQL trigger.

## Quantity rules

- Quantities are positive `DECIMAL(12,3)` values. Direction is stored separately as `IN` or `OUT`.
- A stock issue or downward adjustment cannot make `onHand` negative or reduce it below `reserved`.
- The balance row is locked with `SELECT ... FOR UPDATE` before calculating and applying a movement, so concurrent issues serialize against the same warehouse/variant balance.
- `Available = On-hand - Reserved` remains derived and is not independently mutated by a stock movement.

## Historical integrity

- Migration creates an `OPENING` ledger row for every existing positive `InventoryBalance.onHand`, preserving the opening quantity and a system actor snapshot.
- Each movement stores product name and SKU snapshots, balance before/after, reason, reference, and actor snapshot.
- The movement row is immutable. Correction appends a `REVERSAL` movement; it never edits or deletes the original row.
- Variant, warehouse, and actor-user references are restricted from deletion while ledger entries reference them; deactivate users instead of deleting historical actors.

## Access

- `inventory.view`: list balances and movements.
- `inventory.manage`: create and reverse movements, and manage minimum stock thresholds.
- Cashiers retain view access only; they cannot post or reverse inventory movements.

## Deferred integrations

Purchase receiving, POS sales, online order reservations, returns, and automatic stock updates from those workflows will call the stock movement/reservation services in their later updates. This update establishes the manual movement ledger and transaction-safe balance mutation foundation.
