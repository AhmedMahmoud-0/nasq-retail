-- Customer profile, delivery addresses, and favorites for Phase 6.2.
CREATE TABLE "CustomerProfile" (
    "userId" TEXT NOT NULL,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerProfile_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "CustomerAddress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "governorate" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "streetAddress" TEXT NOT NULL,
    "buildingNumber" TEXT,
    "floor" TEXT,
    "apartment" TEXT,
    "landmark" TEXT,
    "deliveryNotes" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerAddress_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerFavorite" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomerFavorite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerFavorite_userId_productId_key"
    ON "CustomerFavorite"("userId", "productId");
CREATE INDEX "CustomerAddress_userId_isDefault_createdAt_idx"
    ON "CustomerAddress"("userId", "isDefault", "createdAt");
CREATE INDEX "CustomerFavorite_userId_createdAt_idx"
    ON "CustomerFavorite"("userId", "createdAt");

ALTER TABLE "CustomerProfile"
    ADD CONSTRAINT "CustomerProfile_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerAddress"
    ADD CONSTRAINT "CustomerAddress_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerFavorite"
    ADD CONSTRAINT "CustomerFavorite_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerFavorite"
    ADD CONSTRAINT "CustomerFavorite_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
