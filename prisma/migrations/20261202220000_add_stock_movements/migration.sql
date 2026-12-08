CREATE TYPE "StockMovementType" AS ENUM ('OPENING', 'RECEIPT', 'ISSUE', 'ADJUSTMENT', 'REVERSAL');
CREATE TYPE "StockMovementDirection" AS ENUM ('IN', 'OUT');

CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "direction" "StockMovementDirection" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "balanceBefore" DECIMAL(12,3) NOT NULL,
    "balanceAfter" DECIMAL(12,3) NOT NULL,
    "reason" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorEmail" TEXT,
    "reversalOfMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StockMovement_quantity_positive_check" CHECK ("quantity" > 0),
    CONSTRAINT "StockMovement_balanceBefore_nonnegative_check" CHECK ("balanceBefore" >= 0),
    CONSTRAINT "StockMovement_balanceAfter_nonnegative_check" CHECK ("balanceAfter" >= 0),
    CONSTRAINT "StockMovement_balance_delta_check" CHECK (
      ("direction" = 'IN' AND "balanceAfter" = "balanceBefore" + "quantity") OR
      ("direction" = 'OUT' AND "balanceAfter" = "balanceBefore" - "quantity")
    )
);

CREATE UNIQUE INDEX "StockMovement_reversalOfMovementId_key"
ON "StockMovement"("reversalOfMovementId");
CREATE INDEX "StockMovement_warehouseId_createdAt_idx"
ON "StockMovement"("warehouseId", "createdAt");
CREATE INDEX "StockMovement_variantId_createdAt_idx"
ON "StockMovement"("variantId", "createdAt");
CREATE INDEX "StockMovement_actorUserId_createdAt_idx"
ON "StockMovement"("actorUserId", "createdAt");
CREATE INDEX "StockMovement_type_createdAt_idx"
ON "StockMovement"("type", "createdAt");

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_warehouseId_fkey"
FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_variantId_fkey"
FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_reversalOfMovementId_fkey"
FOREIGN KEY ("reversalOfMovementId") REFERENCES "StockMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Every pre-existing physical balance becomes an opening ledger entry so the
-- movement ledger starts in agreement with InventoryBalance after this migration.
INSERT INTO "StockMovement" (
    "id", "warehouseId", "variantId", "productName", "sku", "type", "direction", "quantity",
    "balanceBefore", "balanceAfter", "reason", "reference", "actorUserId",
    "actorName", "actorEmail", "createdAt"
)
SELECT
    'stk_open_' || SUBSTRING(MD5(balance."id") FROM 1 FOR 24),
    balance."warehouseId",
    balance."variantId",
    product."name",
    variant."sku",
    'OPENING'::"StockMovementType",
    'IN'::"StockMovementDirection",
    balance."onHand",
    0,
    balance."onHand",
    'رصيد افتتاحي مرحّل عند إنشاء سجل حركات المخزون.',
    'UPDATE_3_1_OPENING_BALANCE',
    NULL,
    'النظام',
    NULL,
    balance."createdAt"
FROM "InventoryBalance" AS balance
INNER JOIN "ProductVariant" AS variant ON variant."id" = balance."variantId"
INNER JOIN "Product" AS product ON product."id" = variant."productId"
WHERE balance."onHand" > 0;

-- Append-only ledger: corrections must be represented by reversal movements.
CREATE OR REPLACE FUNCTION prevent_stock_movement_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'StockMovement is append-only; use a reversal movement.'
      USING ERRCODE = '55000';
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StockMovement_prevent_update_delete"
BEFORE UPDATE OR DELETE ON "StockMovement"
FOR EACH ROW EXECUTE FUNCTION prevent_stock_movement_mutation();
