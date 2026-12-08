CREATE TABLE "Attribute" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Attribute_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Attribute_name_length_check" CHECK (char_length("name") BETWEEN 2 AND 60),
    CONSTRAINT "Attribute_key_length_check" CHECK (char_length("key") BETWEEN 1 AND 64)
);

CREATE TABLE "AttributeValue" (
    "id" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AttributeValue_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AttributeValue_value_length_check" CHECK (char_length("value") BETWEEN 1 AND 50),
    CONSTRAINT "AttributeValue_sortOrder_check" CHECK ("sortOrder" >= 0)
);

CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "barcode" TEXT,
    "priceOverride" DECIMAL(12,2),
    "combinationKey" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductVariant_sku_length_check" CHECK (char_length("sku") BETWEEN 3 AND 80),
    CONSTRAINT "ProductVariant_barcode_length_check" CHECK ("barcode" IS NULL OR char_length("barcode") BETWEEN 1 AND 64),
    CONSTRAINT "ProductVariant_priceOverride_check" CHECK ("priceOverride" IS NULL OR "priceOverride" >= 0),
    CONSTRAINT "ProductVariant_combinationKey_check" CHECK (char_length("combinationKey") BETWEEN 1 AND 1000)
);

CREATE TABLE "VariantAttributeValue" (
    "variantId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "attributeValueId" TEXT NOT NULL,
    CONSTRAINT "VariantAttributeValue_pkey" PRIMARY KEY ("variantId", "attributeId")
);

CREATE UNIQUE INDEX "Attribute_name_key" ON "Attribute"("name");
CREATE UNIQUE INDEX "Attribute_key_key" ON "Attribute"("key");
CREATE UNIQUE INDEX "AttributeValue_attributeId_value_key" ON "AttributeValue"("attributeId", "value");
CREATE UNIQUE INDEX "AttributeValue_id_attributeId_key" ON "AttributeValue"("id", "attributeId");
CREATE INDEX "AttributeValue_attributeId_isActive_sortOrder_idx" ON "AttributeValue"("attributeId", "isActive", "sortOrder");
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant"("sku");
CREATE UNIQUE INDEX "ProductVariant_barcode_key" ON "ProductVariant"("barcode");
CREATE UNIQUE INDEX "ProductVariant_productId_combinationKey_key" ON "ProductVariant"("productId", "combinationKey");
CREATE INDEX "ProductVariant_productId_isActive_createdAt_idx" ON "ProductVariant"("productId", "isActive", "createdAt");
CREATE INDEX "VariantAttributeValue_attributeValueId_idx" ON "VariantAttributeValue"("attributeValueId");

ALTER TABLE "AttributeValue"
ADD CONSTRAINT "AttributeValue_attributeId_fkey"
FOREIGN KEY ("attributeId") REFERENCES "Attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProductVariant"
ADD CONSTRAINT "ProductVariant_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VariantAttributeValue"
ADD CONSTRAINT "VariantAttributeValue_variantId_fkey"
FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VariantAttributeValue"
ADD CONSTRAINT "VariantAttributeValue_attributeValue_fkey"
FOREIGN KEY ("attributeValueId", "attributeId") REFERENCES "AttributeValue"("id", "attributeId") ON DELETE RESTRICT ON UPDATE CASCADE;
