CREATE TABLE "InventoryBalance" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "onHand" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "reserved" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "minimumQuantity" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InventoryBalance_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InventoryBalance_onHand_nonnegative_check" CHECK ("onHand" >= 0),
    CONSTRAINT "InventoryBalance_reserved_nonnegative_check" CHECK ("reserved" >= 0),
    CONSTRAINT "InventoryBalance_minimumQuantity_nonnegative_check" CHECK ("minimumQuantity" >= 0),
    CONSTRAINT "InventoryBalance_reserved_not_above_onHand_check" CHECK ("reserved" <= "onHand")
);

CREATE UNIQUE INDEX "InventoryBalance_warehouseId_variantId_key"
ON "InventoryBalance"("warehouseId", "variantId");

CREATE INDEX "InventoryBalance_warehouseId_minimumQuantity_idx"
ON "InventoryBalance"("warehouseId", "minimumQuantity");

CREATE INDEX "InventoryBalance_variantId_idx"
ON "InventoryBalance"("variantId");

ALTER TABLE "InventoryBalance"
ADD CONSTRAINT "InventoryBalance_warehouseId_fkey"
FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InventoryBalance"
ADD CONSTRAINT "InventoryBalance_variantId_fkey"
FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill a zero balance for every existing variant in the active primary warehouse.
-- The initial warehouse may be created later by the first-run seed, so the runtime
-- inventory query also treats a missing balance row as a zero balance.
WITH primary_warehouse AS (
    SELECT warehouse."id"
    FROM "Warehouse" AS warehouse
    INNER JOIN "Branch" AS branch ON branch."id" = warehouse."branchId"
    WHERE warehouse."isPrimary" = TRUE
      AND warehouse."isActive" = TRUE
      AND branch."isPrimary" = TRUE
      AND branch."isActive" = TRUE
    ORDER BY warehouse."createdAt" ASC, warehouse."id" ASC
    LIMIT 1
)
INSERT INTO "InventoryBalance" (
    "id", "warehouseId", "variantId", "onHand", "reserved", "minimumQuantity", "createdAt", "updatedAt"
)
SELECT
    'inv_' || SUBSTRING(MD5(primary_warehouse."id" || ':' || variant."id") FROM 1 FOR 24),
    primary_warehouse."id",
    variant."id",
    0,
    0,
    0,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM primary_warehouse
CROSS JOIN "ProductVariant" AS variant
ON CONFLICT ("warehouseId", "variantId") DO NOTHING;
