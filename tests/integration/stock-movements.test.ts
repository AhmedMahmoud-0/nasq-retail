import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "../../src/generated/prisma/client";
import {
  createStockMovement,
  listPrimaryWarehouseStockMovements,
  reverseStockMovement,
} from "../../src/modules/inventory/stock-movements";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const suffix = randomUUID();
const actorId = `stock-actor-${suffix}`;
const categoryId = `stock-category-${suffix}`;
const productId = `stock-product-${suffix}`;
const variantId = `stock-variant-${suffix}`;
const sku = `STK-${suffix.slice(0, 8).toUpperCase()}`;
let warehouseId = "";

async function setup() {
  const now = new Date();
  const warehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true },
  });
  warehouseId = warehouse.id;

  await testPrisma.user.create({
    data: {
      id: actorId,
      name: "اختبار سجل حركات المخزون",
      email: `stock-movements-${suffix}@example.test`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      isActive: true,
    },
  });
  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف حركات ${suffix.slice(0, 6)}`, slug: `stock-moves-${suffix}`, isActive: true },
  });
  await testPrisma.product.create({
    data: {
      id: productId,
      name: `منتج حركات ${suffix.slice(0, 6)}`,
      slug: `stock-product-${suffix}`,
      categoryId,
      basePrice: "300.00",
      isActive: true,
      isPublished: true,
    },
  });
  await testPrisma.productVariant.create({
    data: { id: variantId, productId, sku, combinationKey: `stock-movement-${suffix}`, isActive: true },
  });
  await testPrisma.inventoryBalance.create({
    data: { warehouseId, variantId, onHand: "0.000", reserved: "0.000", minimumQuantity: "2.000" },
  });
}

async function currentOnHand() {
  const balance = await testPrisma.inventoryBalance.findUniqueOrThrow({
    where: { warehouseId_variantId: { warehouseId, variantId } },
  });
  return balance;
}

async function ledgerQuantity() {
  const movements = await testPrisma.stockMovement.findMany({
    where: { warehouseId, variantId },
    select: { direction: true, quantity: true },
  });
  return movements.reduce((total, movement) => total.plus(
    movement.direction === "IN" ? movement.quantity : movement.quantity.negated(),
  ), new Prisma.Decimal(0));
}

describe("append-only stock movements", () => {
  it("records receipts, issues and adjustments, reverses by a new entry, protects reserved stock and serializes concurrent issues", async () => {
    await setup();

    const receipt = await createStockMovement({
      variantId, type: "RECEIPT", direction: "IN", quantity: "10.000", reason: "استلام أولي للاختبار", reference: "GRN-STOCK-001",
    }, actorId);
    expect(receipt).toMatchObject({
      movement: {
        type: "RECEIPT", direction: "IN", balanceBefore: "0.000", balanceAfter: "10.000",
        reference: "GRN-STOCK-001", sku, productName: `منتج حركات ${suffix.slice(0, 6)}`,
        actorName: "اختبار سجل حركات المخزون", reversalOfMovementId: null, canReverse: true,
      },
      balance: { onHand: "10.000", reserved: "0.000", available: "10.000" },
    });

    const issue = await createStockMovement({
      variantId, type: "ISSUE", direction: "OUT", quantity: "2.500", reason: "صرف عينة اختبار", reference: "ISS-STOCK-001",
    }, actorId);
    expect(issue.balance).toMatchObject({ onHand: "7.500", available: "7.500" });

    const adjustment = await createStockMovement({
      variantId, type: "ADJUSTMENT", direction: "OUT", quantity: "0.500", reason: "تسوية فرق جرد", reference: "ADJ-STOCK-001",
    }, actorId);
    expect(adjustment.balance).toMatchObject({ onHand: "7.000", available: "7.000" });

    await testPrisma.inventoryBalance.update({
      where: { warehouseId_variantId: { warehouseId, variantId } },
      data: { reserved: "2.000" },
    });
    await expect(createStockMovement({
      variantId, type: "ISSUE", direction: "OUT", quantity: "5.001", reason: "اختبار حماية الحجز", reference: "ISS-STOCK-002",
    }, actorId)).rejects.toMatchObject({ code: "INSUFFICIENT_AVAILABLE_STOCK", statusCode: 409 });
    expect((await currentOnHand()).onHand.toFixed(3)).toBe("7.000");
    await testPrisma.inventoryBalance.update({
      where: { warehouseId_variantId: { warehouseId, variantId } },
      data: { reserved: "0.000" },
    });

    const reversed = await reverseStockMovement(issue.movement.id, "إلغاء صرف تم تسجيله بالخطأ", actorId);
    expect(reversed).toMatchObject({
      movement: {
        type: "REVERSAL", direction: "IN", balanceBefore: "7.000", balanceAfter: "9.500",
        reversalOfMovementId: issue.movement.id, sku, actorName: "اختبار سجل حركات المخزون", canReverse: false,
      },
      balance: { onHand: "9.500", available: "9.500" },
    });
    await expect(reverseStockMovement(issue.movement.id, "محاولة عكس مكرر", actorId))
      .rejects.toMatchObject({ code: "STOCK_MOVEMENT_ALREADY_REVERSED", statusCode: 409 });
    const originalAfterReverse = await testPrisma.stockMovement.findUniqueOrThrow({ where: { id: issue.movement.id } });
    expect(originalAfterReverse.type).toBe("ISSUE");
    expect(originalAfterReverse.reversalOfMovementId).toBeNull();

    await expect(reverseStockMovement(receipt.movement.id, "سيؤدي إلى رصيد سالب", actorId))
      .rejects.toMatchObject({ code: "STOCK_REVERSAL_INSUFFICIENT_STOCK", statusCode: 409 });

    const concurrent = await Promise.allSettled([
      createStockMovement({ variantId, type: "ISSUE", direction: "OUT", quantity: "6.000", reason: "صرف متزامن أول", reference: "CONCURRENT-1" }, actorId),
      createStockMovement({ variantId, type: "ISSUE", direction: "OUT", quantity: "6.000", reason: "صرف متزامن ثانٍ", reference: "CONCURRENT-2" }, actorId),
    ]);
    expect(concurrent.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(concurrent.filter((result) => result.status === "rejected")).toHaveLength(1);
    const finalBalance = await currentOnHand();
    expect(finalBalance.onHand.toFixed(3)).toBe("3.500");
    expect(finalBalance.reserved.toFixed(3)).toBe("0.000");

    const ledger = await ledgerQuantity();
    expect(ledger.toFixed(3)).toBe(finalBalance.onHand.toFixed(3));

    await expect(testPrisma.stockMovement.update({
      where: { id: receipt.movement.id }, data: { reason: "محاولة تعديل السجل الأصلي" },
    })).rejects.toThrow("StockMovement is append-only");
    await expect(testPrisma.stockMovement.delete({ where: { id: receipt.movement.id } }))
      .rejects.toThrow("StockMovement is append-only");

    const recent = await listPrimaryWarehouseStockMovements(100);
    expect(recent.some((movement) => movement.id === receipt.movement.id && movement.reversedByMovementId === null)).toBe(true);
    expect(recent.some((movement) => movement.id === reversed.movement.id && movement.reversalOfMovementId === issue.movement.id)).toBe(true);

    const auditCount = await testPrisma.auditLog.count({
      where: { actorUserId: actorId, entityType: "STOCK_MOVEMENT", action: { in: ["STOCK_MOVEMENT_CREATED", "STOCK_MOVEMENT_REVERSED"] } },
    });
    expect(auditCount).toBe(5);
  });
});

// Ledger fixtures are intentionally retained: StockMovement is append-only and
// warehouse/product references are restricted to preserve historical integrity.
afterAll(async () => {
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
