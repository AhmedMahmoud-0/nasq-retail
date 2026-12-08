import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  listPrimaryWarehouseInventory,
  updateVariantMinimumQuantity,
} from "../../src/modules/inventory/inventory-management";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = randomUUID();
const categoryId = `inventory-category-${actorId}`;
const productId = `inventory-product-${actorId}`;
const variantId = `inventory-variant-${actorId}`;
const unbalancedVariantId = `inventory-zero-variant-${actorId}`;
const sku = `INV-${actorId.slice(0, 8).toUpperCase()}`;
let balanceId: string | undefined;

async function expectDatabaseCheckConstraintViolation(
  operation: Promise<unknown>,
  constraintName: string,
) {
  const error = await operation.then(
    () => undefined,
    (caught: unknown) => caught,
  );

  expect(error).toBeDefined();
  expect(error).toMatchObject({
    code: expect.stringMatching(/^(P2004|P2039)$/),
    message: expect.stringContaining(constraintName),
  });
}

async function createFixtures() {
  const now = new Date();
  await testPrisma.user.create({
    data: {
      id: actorId,
      name: "اختبار إدارة المخزون",
      email: `nasq-inventory-${actorId}@example.test`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      isActive: true,
    },
  });

  const warehouse = await testPrisma.warehouse.findFirst({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true },
  });
  if (!warehouse) throw new Error("The primary warehouse fixture is missing. Run npm run db:seed before integration tests.");

  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف مخزون ${actorId.slice(0, 6)}`, slug: `inventory-test-${actorId}`, isActive: true },
  });
  await testPrisma.product.create({
    data: {
      id: productId,
      name: `منتج مخزون ${actorId.slice(0, 6)}`,
      slug: `inventory-product-${actorId}`,
      categoryId,
      basePrice: "250.00",
      isActive: true,
      isPublished: true,
    },
  });
  await testPrisma.productVariant.create({
    data: {
      id: variantId,
      productId,
      sku,
      combinationKey: `inventory-${actorId}`,
      isActive: true,
    },
  });
  const balance = await testPrisma.inventoryBalance.create({
    data: {
      warehouseId: warehouse.id,
      variantId,
      onHand: "8.000",
      reserved: "2.000",
      minimumQuantity: "5.000",
    },
  });
  balanceId = balance.id;
  await testPrisma.productVariant.create({
    data: {
      id: unbalancedVariantId,
      productId,
      sku: `${sku}-ZERO`,
      combinationKey: `inventory-zero-${actorId}`,
      isActive: true,
    },
  });
}

describe("warehouse inventory balances", () => {
  it("lists the primary warehouse, calculates Available, tracks minimum quantities, and audits changes", async () => {
    await createFixtures();

    const inventory = await listPrimaryWarehouseInventory();
    expect(inventory.warehouse.code).toBe("MAIN");
    const row = inventory.items.find((item) => item.variantId === variantId);
    const zeroRow = inventory.items.find((item) => item.variantId === unbalancedVariantId);
    expect(zeroRow).toMatchObject({
      onHand: "0.000",
      reserved: "0.000",
      available: "0.000",
      minimumQuantity: "0.000",
      stockStatus: "OUT_OF_STOCK",
    });
    expect(row).toMatchObject({
      productName: expect.stringContaining("منتج مخزون"),
      sku,
      onHand: "8.000",
      reserved: "2.000",
      available: "6.000",
      minimumQuantity: "5.000",
      stockStatus: "IN_STOCK",
    });

    const updated = await updateVariantMinimumQuantity(variantId, { minimumQuantity: "7.000" }, actorId);
    expect(updated).toMatchObject({
      variantId,
      onHand: "8.000",
      reserved: "2.000",
      available: "6.000",
      minimumQuantity: "7.000",
      stockStatus: "LOW_STOCK",
    });

    if (!balanceId) throw new Error("Inventory balance fixture was not created.");
    const persisted = await testPrisma.inventoryBalance.findUniqueOrThrow({ where: { id: balanceId } });
    expect(persisted.onHand.toFixed(3)).toBe("8.000");
    expect(persisted.reserved.toFixed(3)).toBe("2.000");
    expect(persisted.minimumQuantity.toFixed(3)).toBe("7.000");
    await expectDatabaseCheckConstraintViolation(
      testPrisma.inventoryBalance.update({
        where: { id: balanceId },
        data: { reserved: "8.001" },
      }),
      "InventoryBalance_reserved_not_above_onHand_check",
    );
    const afterInvalidReservation = await testPrisma.inventoryBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    expect(afterInvalidReservation.onHand.toFixed(3)).toBe("8.000");
    expect(afterInvalidReservation.reserved.toFixed(3)).toBe("2.000");

    await expectDatabaseCheckConstraintViolation(
      testPrisma.inventoryBalance.update({
        where: { id: balanceId },
        data: { onHand: "-0.001" },
      }),
      "InventoryBalance_onHand_nonnegative_check",
    );
    const afterInvalidOnHand = await testPrisma.inventoryBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    expect(afterInvalidOnHand.onHand.toFixed(3)).toBe("8.000");
    expect(afterInvalidOnHand.reserved.toFixed(3)).toBe("2.000");

    const audit = await testPrisma.auditLog.findFirstOrThrow({
      where: { actorUserId: actorId, action: "INVENTORY_MINIMUM_UPDATED", entityType: "INVENTORY_BALANCE" },
    });
    expect(audit.afterData).toMatchObject({ sku, available: "6.000", minimumQuantity: "7.000" });

    const initialized = await updateVariantMinimumQuantity(
      unbalancedVariantId,
      { minimumQuantity: "2.500" },
      actorId,
    );
    expect(initialized).toMatchObject({
      variantId: unbalancedVariantId,
      onHand: "0.000",
      reserved: "0.000",
      available: "0.000",
      minimumQuantity: "2.500",
      stockStatus: "OUT_OF_STOCK",
    });
  });

  it("rejects updates for variants that do not exist", async () => {
    await expect(updateVariantMinimumQuantity("missing-inventory-variant", { minimumQuantity: "1.000" }, actorId))
      .rejects.toMatchObject({ code: "INVENTORY_VARIANT_NOT_FOUND", statusCode: 404 });
  });
});

afterAll(async () => {
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
  if (balanceId) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
  await testPrisma.inventoryBalance.deleteMany({ where: { variantId: unbalancedVariantId } });
  await testPrisma.productVariant.deleteMany({ where: { id: { in: [variantId, unbalancedVariantId] } } });
  await testPrisma.product.deleteMany({ where: { id: productId } });
  await testPrisma.category.deleteMany({ where: { id: categoryId } });
  await testPrisma.user.deleteMany({ where: { id: actorId } });
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
