CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" TEXT NOT NULL,
    "basePrice" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "isPublished" BOOLEAN NOT NULL DEFAULT FALSE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Product_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Product_name_length_check" CHECK (char_length("name") BETWEEN 2 AND 120),
    CONSTRAINT "Product_slug_length_check" CHECK (char_length("slug") BETWEEN 1 AND 80),
    CONSTRAINT "Product_basePrice_nonnegative_check" CHECK ("basePrice" >= 0),
    CONSTRAINT "Product_published_requires_active_check" CHECK (NOT "isPublished" OR "isActive")
);

CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "imageData" BYTEA NOT NULL,
    "imageMimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductImage_image_integrity_check" CHECK (
        "imageMimeType" IN ('image/png', 'image/jpeg', 'image/webp')
        AND "sizeBytes" BETWEEN 1 AND 3145728
        AND octet_length("imageData") = "sizeBytes"
    ),
    CONSTRAINT "ProductImage_sortOrder_range_check" CHECK ("sortOrder" BETWEEN 0 AND 4)
);

CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");
CREATE INDEX "Product_categoryId_isActive_isPublished_idx" ON "Product"("categoryId", "isActive", "isPublished");
CREATE INDEX "Product_isActive_isPublished_updatedAt_idx" ON "Product"("isActive", "isPublished", "updatedAt");
CREATE UNIQUE INDEX "ProductImage_productId_sortOrder_key" ON "ProductImage"("productId", "sortOrder");
CREATE INDEX "ProductImage_productId_sortOrder_createdAt_idx" ON "ProductImage"("productId", "sortOrder", "createdAt");

ALTER TABLE "Product"
ADD CONSTRAINT "Product_categoryId_fkey"
FOREIGN KEY ("categoryId") REFERENCES "Category"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProductImage"
ADD CONSTRAINT "ProductImage_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
