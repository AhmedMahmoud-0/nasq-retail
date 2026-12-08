import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  addAttributeValues,
  createAttribute,
  generateProductVariants,
  getProductVariantManagement,
  updateProductVariant,
} from "../../src/modules/catalog/variant-management";
import {
  parseAddAttributeValuesInput,
  parseCreateAttributeInput,
  parseGenerateVariantsInput,
  parseUpdateProductVariantInput,
} from "../../src/modules/catalog/variant-validation";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = randomUUID();
const categoryId = `variant-test-category-${actorId}`;
const productIds: string[] = [];
const attributeIds: string[] = [];

async function createFixtures() {
  const now = new Date();
  await testPrisma.user.create({
    data: {
      id: actorId,
      name: "اختبار إدارة المتغيرات",
      email: `nasq-variants-${actorId}@example.test`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      isActive: true,
    },
  });
  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف المتغيرات ${actorId.slice(0, 6)}`, slug: `variant-test-${actorId}`, isActive: true },
  });
}

describe("product variants", () => {
  it("generates unique combinations and SKUs, supports optional barcode and price overrides, and audits changes", async () => {
    await createFixtures();
    const product = await testPrisma.product.create({
      data: {
        name: `قميص متغيرات ${actorId.slice(0, 6)}`,
        slug: `variant-product-${actorId}`,
        categoryId,
        basePrice: "350.00",
        isActive: true,
        isPublished: false,
      },
      select: { id: true },
    });
    productIds.push(product.id);

    const color = await createAttribute(parseCreateAttributeInput({ name: `لون ${actorId.slice(0, 5)}`, values: ["أسود", "أبيض"] }), actorId);
    const size = await createAttribute(parseCreateAttributeInput({ name: `مقاس ${actorId.slice(0, 5)}`, values: ["S", "M", "L"] }), actorId);
    attributeIds.push(color.id, size.id);

    const colorValues = await testPrisma.attributeValue.findMany({ where: { attributeId: color.id }, select: { id: true } });
    const sizeValues = await testPrisma.attributeValue.findMany({ where: { attributeId: size.id }, select: { id: true } });
    const axes = parseGenerateVariantsInput({
      axes: [
        { attributeId: color.id, valueIds: colorValues.map((value) => value.id) },
        { attributeId: size.id, valueIds: sizeValues.map((value) => value.id) },
      ],
    });

    expect(await generateProductVariants(product.id, axes, actorId)).toEqual({ createdCount: 6, existingCount: 0, totalRequested: 6 });

    const material = await createAttribute(parseCreateAttributeInput({ name: `خامة ${actorId.slice(0, 5)}`, values: ["قطن", "كتان"] }), actorId);
    attributeIds.push(material.id);
    const materialValues = await testPrisma.attributeValue.findMany({ where: { attributeId: material.id }, select: { id: true } });
    const expandedDimensions = parseGenerateVariantsInput({
      axes: [...axes.axes, { attributeId: material.id, valueIds: materialValues.map((value) => value.id) }],
    });
    await expect(generateProductVariants(product.id, expandedDimensions, actorId)).rejects.toMatchObject({
      code: "PRODUCT_ATTRIBUTE_SET_LOCKED",
      statusCode: 409,
    });
    await expect(generateProductVariants(product.id, parseGenerateVariantsInput({ axes: [axes.axes[0]] }), actorId))
      .rejects.toMatchObject({ code: "PRODUCT_ATTRIBUTE_REQUIRED", statusCode: 400 });

    await addAttributeValues(color.id, parseAddAttributeValuesInput({ values: ["أزرق"] }), actorId);
    const expandedColorValues = await testPrisma.attributeValue.findMany({ where: { attributeId: color.id }, select: { id: true } });
    const expandedAxes = parseGenerateVariantsInput({
      axes: [
        { attributeId: color.id, valueIds: expandedColorValues.map((value) => value.id) },
        { attributeId: size.id, valueIds: sizeValues.map((value) => value.id) },
      ],
    });
    expect(await generateProductVariants(product.id, expandedAxes, actorId)).toEqual({ createdCount: 3, existingCount: 6, totalRequested: 9 });
    expect(await generateProductVariants(product.id, expandedAxes, actorId)).toEqual({ createdCount: 0, existingCount: 9, totalRequested: 9 });

    let management = await getProductVariantManagement(product.id);
    expect(management?.productAttributes).toHaveLength(2);
    expect(management?.productAttributes.find((attribute) => attribute.id === color.id)?.values).toHaveLength(3);
    expect(management?.variants).toHaveLength(9);
    expect(new Set(management?.variants.map((variant) => variant.sku)).size).toBe(9);
    expect(management?.variants.every((variant) => variant.effectivePrice === "350.00")).toBe(true);
    expect(management?.variants.every((variant) => variant.attributes.length === 2)).toBe(true);

    const first = management!.variants[0];
    const second = management!.variants[1];
    await updateProductVariant(product.id, first.id, parseUpdateProductVariantInput({ barcode: "6221234567890", priceOverride: "299.5" }), actorId);
    await expect(updateProductVariant(product.id, second.id, parseUpdateProductVariantInput({ barcode: "6221234567890" }), actorId))
      .rejects.toThrow("مستخدم بالفعل");

    await updateProductVariant(product.id, first.id, parseUpdateProductVariantInput({ isActive: false }), actorId);
    management = await getProductVariantManagement(product.id);
    expect(management?.variants.find((variant) => variant.id === first.id)).toMatchObject({
      barcode: "6221234567890",
      priceOverride: "299.50",
      effectivePrice: "299.50",
      isActive: false,
    });

    const auditCount = await testPrisma.auditLog.count({
      where: { actorUserId: actorId, entityType: "PRODUCT", entityId: product.id },
    });
    expect(auditCount).toBeGreaterThanOrEqual(2);
  });
});

afterAll(async () => {
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
  for (const productId of productIds) {
    await testPrisma.productVariant.deleteMany({ where: { productId } });
      await testPrisma.product.deleteMany({ where: { id: productId } });
  }
  for (const attributeId of attributeIds) {
    await testPrisma.attributeValue.deleteMany({ where: { attributeId } });
    await testPrisma.attribute.deleteMany({ where: { id: attributeId } });
  }
  await testPrisma.category.deleteMany({ where: { id: categoryId } });
  await testPrisma.user.deleteMany({ where: { id: actorId } });
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
