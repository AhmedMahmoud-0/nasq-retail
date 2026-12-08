import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getPosCatalog } from "../../src/modules/pos/pos-catalog";
import { parsePosCatalogQuery } from "../../src/modules/pos/pos-catalog-validation";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const suffix = randomUUID();
const categoryId = `pos-category-${suffix}`;
const productId = `pos-product-${suffix}`;
const variantId = `pos-variant-${suffix}`;
const outOfStockVariantId = `pos-variant-empty-${suffix}`;
const sku = `POS-${suffix.slice(0, 8).toUpperCase()}`;
const barcode = `622${suffix.replace(/-/g, "").slice(0, 10)}`;
let primaryWarehouseId: string | undefined;

async function createFixtures() {
  const warehouse = await testPrisma.warehouse.findFirst({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true },
  });
  if (!warehouse) throw new Error("The primary warehouse fixture is missing. Run npm run db:seed before integration tests.");
  primaryWarehouseId = warehouse.id;

  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف POS ${suffix.slice(0, 6)}`, slug: `pos-category-${suffix}`, isActive: true },
  });
  await testPrisma.product.create({
    data: {
      id: productId,
      name: `قميص POS ${suffix.slice(0, 6)}`,
      slug: `pos-product-${suffix}`,
      categoryId,
      basePrice: "350.00",
      isActive: true,
      isPublished: false,
    },
  });
  await testPrisma.productVariant.create({
    data: { id: variantId, productId, sku, barcode, combinationKey: `pos-${suffix}`, isActive: true },
  });
  await testPrisma.productVariant.create({
    data: { id: outOfStockVariantId, productId, sku: `${sku}-EMPTY`, combinationKey: `pos-empty-${suffix}`, isActive: true },
  });
  await testPrisma.inventoryBalance.create({
    data: {
      warehouseId: warehouse.id,
      variantId,
      onHand: "7.000",
      reserved: "2.000",
      minimumQuantity: "0.000",
      movingAverageUnitCost: "120.0000",
    },
  });
}

describe("POS catalog read model", () => {
  it("returns active unpublished products, available variants, and exact barcode matches without exposing cost", async () => {
    await createFixtures();

    const catalog = await getPosCatalog(parsePosCatalogQuery(new URLSearchParams(`search=${encodeURIComponent(sku)}`)));
    const product = catalog.products.find((item) => item.id === productId);
    expect(product).toMatchObject({ name: expect.stringContaining("قميص POS"), categoryId });
    expect(product?.variants).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: variantId,
        sku,
        barcode,
        onHand: "7.000",
        reserved: "2.000",
        available: "5.000",
        isAvailable: true,
      }),
      expect.objectContaining({ id: outOfStockVariantId, available: "0.000", isAvailable: false }),
    ]));
    expect(JSON.stringify(product)).not.toContain("movingAverageUnitCost");
    expect(catalog.warehouse.id).toBe(primaryWarehouseId);

    const barcodeCatalog = await getPosCatalog(parsePosCatalogQuery(new URLSearchParams(`barcode=${barcode}`)));
    expect(barcodeCatalog.barcodeMatch).toMatchObject({
      productId,
      variantId,
      sku,
      barcode,
      available: "5.000",
      isAvailable: true,
    });
  });
});

afterAll(async () => {
  await testPrisma.inventoryBalance.deleteMany({ where: { variantId: { in: [variantId, outOfStockVariantId] } } });
  await testPrisma.productVariant.deleteMany({ where: { id: { in: [variantId, outOfStockVariantId] } } });
  await testPrisma.product.deleteMany({ where: { id: productId } });
  await testPrisma.category.deleteMany({ where: { id: categoryId } });
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
