CREATE TYPE "StorefrontOrderStatus" AS ENUM (
  'RECEIVED',
  'UNDER_REVIEW',
  'PREPARING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'DELIVERY_FAILED'
);

CREATE TYPE "StorefrontPaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');
CREATE TYPE "StorefrontReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'CONSUMED');
CREATE TYPE "StorefrontPaymentKind" AS ENUM ('CASH_ON_DELIVERY', 'ONLINE');

CREATE SEQUENCE "StorefrontOrder_number_seq" START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

CREATE TABLE "StorefrontShippingOption" (
  "id" TEXT NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" VARCHAR(240),
  "fee" DECIMAL(12,2) NOT NULL,
  "coveredGovernorates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontShippingOption_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StorefrontShippingOption_isActive_sortOrder_name_idx"
  ON "StorefrontShippingOption"("isActive", "sortOrder", "name");

CREATE TABLE "StorefrontPaymentOption" (
  "id" TEXT NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(240),
  "kind" "StorefrontPaymentKind" NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontPaymentOption_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StorefrontPaymentOption_code_key" ON "StorefrontPaymentOption"("code");
CREATE INDEX "StorefrontPaymentOption_isActive_sortOrder_idx"
  ON "StorefrontPaymentOption"("isActive", "sortOrder");

INSERT INTO "StorefrontPaymentOption" (
  "id", "code", "name", "description", "kind", "isActive", "sortOrder", "updatedAt"
) VALUES (
  'store-payment-cod', 'CASH_ON_DELIVERY', 'الدفع عند الاستلام',
  'يتم تحصيل قيمة الطلب عند التسليم. لا يتم تحصيل مبلغ إلكتروني عند تأكيد الطلب.',
  'CASH_ON_DELIVERY', TRUE, 10, CURRENT_TIMESTAMP
);

CREATE TABLE "StorefrontOrder" (
  "id" TEXT NOT NULL,
  "number" VARCHAR(32) NOT NULL,
  "idempotencyKey" VARCHAR(64) NOT NULL,
  "requestFingerprint" VARCHAR(64) NOT NULL,
  "confirmationToken" VARCHAR(64) NOT NULL,
  "userId" TEXT,
  "status" "StorefrontOrderStatus" NOT NULL DEFAULT 'RECEIVED',
  "paymentStatus" "StorefrontPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "customerName" VARCHAR(100) NOT NULL,
  "phone" VARCHAR(24) NOT NULL,
  "email" VARCHAR(254),
  "governorate" VARCHAR(60) NOT NULL,
  "city" VARCHAR(80) NOT NULL,
  "district" VARCHAR(80),
  "streetAddress" VARCHAR(200) NOT NULL,
  "buildingNumber" VARCHAR(30),
  "floor" VARCHAR(30),
  "apartment" VARCHAR(30),
  "landmark" VARCHAR(160),
  "deliveryNotes" VARCHAR(500),
  "shippingOptionId" TEXT,
  "shippingOptionName" VARCHAR(100) NOT NULL,
  "shippingFee" DECIMAL(12,2) NOT NULL,
  "paymentOptionId" TEXT,
  "paymentOptionCode" VARCHAR(40) NOT NULL,
  "paymentOptionName" VARCHAR(80) NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "discountTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "StorefrontOrder_shippingOptionId_fkey" FOREIGN KEY ("shippingOptionId") REFERENCES "StorefrontShippingOption"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "StorefrontOrder_paymentOptionId_fkey" FOREIGN KEY ("paymentOptionId") REFERENCES "StorefrontPaymentOption"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StorefrontOrder_number_key" ON "StorefrontOrder"("number");
CREATE UNIQUE INDEX "StorefrontOrder_idempotencyKey_key" ON "StorefrontOrder"("idempotencyKey");
CREATE UNIQUE INDEX "StorefrontOrder_confirmationToken_key" ON "StorefrontOrder"("confirmationToken");
CREATE INDEX "StorefrontOrder_userId_createdAt_idx" ON "StorefrontOrder"("userId", "createdAt");
CREATE INDEX "StorefrontOrder_status_createdAt_idx" ON "StorefrontOrder"("status", "createdAt");
CREATE INDEX "StorefrontOrder_phone_createdAt_idx" ON "StorefrontOrder"("phone", "createdAt");
CREATE INDEX "StorefrontOrder_createdAt_idx" ON "StorefrontOrder"("createdAt");

CREATE TABLE "StorefrontOrderItem" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "variantId" TEXT,
  "productName" VARCHAR(180) NOT NULL,
  "productSlug" VARCHAR(180) NOT NULL,
  "sku" VARCHAR(80) NOT NULL,
  "attributes" JSONB NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" DECIMAL(12,2) NOT NULL,
  "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorefrontOrderItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StorefrontOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StorefrontOrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "StorefrontOrderItem_orderId_createdAt_idx" ON "StorefrontOrderItem"("orderId", "createdAt");
CREATE INDEX "StorefrontOrderItem_variantId_idx" ON "StorefrontOrderItem"("variantId");

CREATE TABLE "StorefrontStockReservation" (
  "id" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "inventoryBalanceId" TEXT NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  "status" "StorefrontReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontStockReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorefrontStockReservation_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "StorefrontOrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StorefrontStockReservation_inventoryBalanceId_fkey" FOREIGN KEY ("inventoryBalanceId") REFERENCES "InventoryBalance"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "StorefrontStockReservation_orderItemId_status_idx"
  ON "StorefrontStockReservation"("orderItemId", "status");
CREATE INDEX "StorefrontStockReservation_inventoryBalanceId_status_idx"
  ON "StorefrontStockReservation"("inventoryBalanceId", "status");
