ALTER TYPE "JournalEntrySourceType" ADD VALUE IF NOT EXISTS 'POS_SALE';
ALTER TYPE "CashMovementSourceType" ADD VALUE IF NOT EXISTS 'POS_SALE';

CREATE TYPE "PosSaleStatus" AS ENUM ('COMPLETED');
CREATE SEQUENCE "PosSale_number_seq" START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

CREATE TABLE "PosSale" (
  "id" TEXT NOT NULL,
  "number" VARCHAR(30) NOT NULL,
  "idempotencyKey" VARCHAR(64) NOT NULL,
  "status" "PosSaleStatus" NOT NULL DEFAULT 'COMPLETED',
  "warehouseId" TEXT NOT NULL,
  "cashierUserId" TEXT,
  "cashierName" VARCHAR(120) NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "discountTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "totalCost" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "soldAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PosSale_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PosSale_totals_check" CHECK ("subtotal" >= 0 AND "discountTotal" >= 0 AND "total" > 0 AND "totalCost" >= 0 AND "discountTotal" <= "subtotal" AND "total" = "subtotal" - "discountTotal"),
  CONSTRAINT "PosSale_currency_check" CHECK ("currencyCode" ~ '^[A-Z]{3}$')
);
CREATE UNIQUE INDEX "PosSale_number_key" ON "PosSale"("number");
CREATE UNIQUE INDEX "PosSale_idempotencyKey_key" ON "PosSale"("idempotencyKey");
CREATE INDEX "PosSale_soldAt_createdAt_idx" ON "PosSale"("soldAt", "createdAt");
CREATE INDEX "PosSale_cashierUserId_soldAt_idx" ON "PosSale"("cashierUserId", "soldAt");
CREATE INDEX "PosSale_warehouseId_soldAt_idx" ON "PosSale"("warehouseId", "soldAt");
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_cashierUserId_fkey" FOREIGN KEY ("cashierUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PosSaleItem" (
  "id" TEXT NOT NULL,
  "saleId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "productName" VARCHAR(180) NOT NULL,
  "sku" VARCHAR(80) NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  "unitPrice" DECIMAL(12,2) NOT NULL,
  "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "unitCost" DECIMAL(14,4) NOT NULL,
  "totalCost" DECIMAL(14,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PosSaleItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PosSaleItem_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "PosSaleItem_price_check" CHECK ("unitPrice" >= 0 AND "subtotal" >= 0 AND "discountAmount" >= 0 AND "total" >= 0 AND "unitCost" >= 0 AND "totalCost" >= 0),
  CONSTRAINT "PosSaleItem_discount_check" CHECK ("discountPercent" >= 0 AND "discountPercent" <= 100 AND "discountAmount" <= "subtotal" AND "total" = "subtotal" - "discountAmount")
);
CREATE INDEX "PosSaleItem_saleId_createdAt_idx" ON "PosSaleItem"("saleId", "createdAt");
CREATE INDEX "PosSaleItem_variantId_createdAt_idx" ON "PosSaleItem"("variantId", "createdAt");
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "PosSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CashMovement" ADD COLUMN "posSaleId" TEXT;
CREATE UNIQUE INDEX "CashMovement_posSaleId_key" ON "CashMovement"("posSaleId");
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_posSaleId_fkey" FOREIGN KEY ("posSaleId") REFERENCES "PosSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
