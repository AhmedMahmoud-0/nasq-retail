CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "parentId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "imageData" BYTEA,
    "imageMimeType" TEXT,
    "imageUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Category_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Category_parent_not_self_check" CHECK ("parentId" IS NULL OR "parentId" <> "id"),
    CONSTRAINT "Category_sortOrder_range_check" CHECK ("sortOrder" BETWEEN 0 AND 9999),
    CONSTRAINT "Category_image_integrity_check" CHECK (
        ("imageData" IS NULL AND "imageMimeType" IS NULL AND "imageUpdatedAt" IS NULL)
        OR (
            "imageData" IS NOT NULL
            AND "imageMimeType" IS NOT NULL
            AND "imageMimeType" IN ('image/png', 'image/jpeg', 'image/webp')
            AND "imageUpdatedAt" IS NOT NULL
            AND octet_length("imageData") BETWEEN 1 AND 3145728
        )
    )
);

CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");
CREATE INDEX "Category_parentId_sortOrder_idx" ON "Category"("parentId", "sortOrder");
CREATE INDEX "Category_isActive_sortOrder_idx" ON "Category"("isActive", "sortOrder");

ALTER TABLE "Category"
ADD CONSTRAINT "Category_parentId_fkey"
FOREIGN KEY ("parentId") REFERENCES "Category"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
