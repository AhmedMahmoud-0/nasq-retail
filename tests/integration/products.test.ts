import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  addProductImage,
  createProduct,
  getProductImage,
  listProducts,
  removeProductImage,
  updateProduct,
} from "../../src/modules/catalog/product-management";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = randomUUID();
const categoryId = `product-test-category-${actorId}`;
const productIds: string[] = [];

async function createFixtures() {
  const now = new Date();
  await testPrisma.user.create({
    data: {
      id: actorId,
      name: "اختبار إدارة المنتجات",
      email: `nasq-products-${actorId}@example.test`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      isActive: true,
    },
  });
  await testPrisma.category.create({
    data: {
      id: categoryId,
      name: `تصنيف اختبار ${actorId.slice(0, 6)}`,
      slug: `product-test-${actorId}`,
      isActive: true,
    },
  });
}

describe("product management", () => {
  it("creates and edits a product, stores a product image, controls publication, and audits changes", async () => {
    await createFixtures();

    const product = await createProduct({
      name: `قميص اختبار ${actorId.slice(0, 6)}`,
      description: "وصف أولي",
      categoryId,
      basePrice: "249.50",
      isActive: true,
      isPublished: false,
    }, actorId);
    productIds.push(product.id);

    let listed = await listProducts(true);
    const originalSlug = listed.find((item) => item.id === product.id)?.slug;
    expect(listed.find((item) => item.id === product.id)).toMatchObject({
      categoryId,
      basePrice: "249.50",
      isActive: true,
      isPublished: false,
      images: [],
    });

    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    await expect(addProductImage(product.id, new Uint8Array([1, 2, 3]), "image/png", actorId))
      .rejects.toThrow("صيغة الصورة");
    const image = await addProductImage(product.id, png, "image/png", actorId);
    for (let index = 0; index < 4; index += 1) {
      await addProductImage(product.id, png, "image/png", actorId);
    }
    expect((await getProductImage(product.id, image.id, true))?.imageMimeType).toBe("image/png");
    expect(await getProductImage(product.id, image.id)).toBeNull();
    expect((await listProducts(true)).find((item) => item.id === product.id)?.images).toHaveLength(5);
    await expect(addProductImage(product.id, png, "image/png", actorId)).rejects.toThrow("5 صور");

    await updateProduct(product.id, {
      name: `قميص معدل ${actorId.slice(0, 6)}`,
      description: "وصف محدث",
      basePrice: "310.00",
      isPublished: true,
    }, actorId);
    expect((await getProductImage(product.id, image.id))?.imageMimeType).toBe("image/png");
    const updatedProduct = (await listProducts(true)).find((item) => item.id === product.id);
    expect(updatedProduct?.slug).toBe(originalSlug);
    expect(updatedProduct?.name).toBe(`قميص معدل ${actorId.slice(0, 6)}`);

    await testPrisma.category.update({ where: { id: categoryId }, data: { isActive: false } });
    expect(await getProductImage(product.id, image.id)).toBeNull();
    await expect(updateProduct(product.id, { isPublished: true }, actorId)).rejects.toThrow("تصنيف غير نشط");
    await testPrisma.category.update({ where: { id: categoryId }, data: { isActive: true } });
    expect((await getProductImage(product.id, image.id))?.imageMimeType).toBe("image/png");

    await updateProduct(product.id, { isActive: false }, actorId);
    expect((await listProducts(true)).find((item) => item.id === product.id)).toMatchObject({
      isActive: false,
      isPublished: false,
    });
    expect(await getProductImage(product.id, image.id)).toBeNull();
    listed = await listProducts(false);
    expect(listed.some((item) => item.id === product.id)).toBe(false);

    const removed = await removeProductImage(product.id, image.id, actorId);
    expect(removed.removed).toBe(true);
    expect(await getProductImage(product.id, image.id, true)).toBeNull();

    await testPrisma.category.update({ where: { id: categoryId }, data: { isActive: false } });
    await expect(createProduct({
      name: `منتج غير صالح ${actorId.slice(0, 6)}`,
      description: null,
      categoryId,
      basePrice: "10.00",
      isActive: true,
      isPublished: false,
    }, actorId)).rejects.toThrow("تصنيف غير نشط");

    const auditCount = await testPrisma.auditLog.count({
      where: { entityType: "PRODUCT", entityId: product.id, actorUserId: actorId },
    });
    expect(auditCount).toBeGreaterThanOrEqual(4);
  });
});

afterAll(async () => {
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
  for (const productId of productIds) {
    await testPrisma.productImage.deleteMany({ where: { productId } });
    await testPrisma.product.deleteMany({ where: { id: productId } });
  }
  await testPrisma.category.deleteMany({ where: { id: categoryId } });
  await testPrisma.user.deleteMany({ where: { id: actorId } });
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
