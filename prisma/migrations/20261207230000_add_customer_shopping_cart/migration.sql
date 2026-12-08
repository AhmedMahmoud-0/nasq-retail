-- Persistent customer carts. Guest carts remain in the browser until sign-in.
CREATE TABLE "CustomerCart" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerCart_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerCartItem" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerCartItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CustomerCartItem_quantity_check" CHECK ("quantity" >= 1 AND "quantity" <= 99)
);

CREATE UNIQUE INDEX "CustomerCart_userId_key" ON "CustomerCart"("userId");
CREATE UNIQUE INDEX "CustomerCartItem_cartId_variantId_key" ON "CustomerCartItem"("cartId", "variantId");
CREATE INDEX "CustomerCartItem_variantId_idx" ON "CustomerCartItem"("variantId");

ALTER TABLE "CustomerCart"
    ADD CONSTRAINT "CustomerCart_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerCartItem"
    ADD CONSTRAINT "CustomerCartItem_cartId_fkey"
    FOREIGN KEY ("cartId") REFERENCES "CustomerCart"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerCartItem"
    ADD CONSTRAINT "CustomerCartItem_variantId_fkey"
    FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
