-- AlterTable
ALTER TABLE "ChartAccount" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "JournalEntry" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "OpeningBalanceLine" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "OpeningBalanceSet" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "PosSaleItem" ALTER COLUMN "discountPercent" DROP DEFAULT;

-- RenameForeignKey
ALTER TABLE "VariantAttributeValue" RENAME CONSTRAINT "VariantAttributeValue_attributeValue_fkey" TO "VariantAttributeValue_attributeValueId_attributeId_fkey";
