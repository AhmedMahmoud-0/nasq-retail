import "server-only";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { findPrimaryWarehouse } from "./inventory-management";
import { calculateInventoryValue, calculateMovingWeightedAverageCost, calculateMovementTotalCost } from "./cost-calculations";
import type { CreateStockMovementInput } from "./stock-movement-validation";

type MovementDirection = "IN" | "OUT";
type MovementType = "OPENING" | "RECEIPT" | "ISSUE" | "ADJUSTMENT" | "REVERSAL";
const MAX_INVENTORY_QUANTITY = new Prisma.Decimal("999999999.999");

function movementError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function fixed(value: Prisma.Decimal): string {
  return value.toFixed(3);
}

function fixedUnitCost(value: Prisma.Decimal | null): string | null {
  return value?.toFixed(4) ?? null;
}

function fixedMoney(value: Prisma.Decimal | null): string | null {
  return value?.toFixed(2) ?? null;
}

function movementLabel(type: MovementType, direction: MovementDirection): string {
  if (type === "OPENING") return "رصيد افتتاحي";
  if (type === "REVERSAL") return direction === "IN" ? "حركة عكسية · زيادة" : "حركة عكسية · نقص";
  if (type === "RECEIPT") return "استلام";
  if (type === "ISSUE") return "صرف";
  return direction === "IN" ? "تسوية زيادة" : "تسوية نقص";
}

async function lockInventoryBalance(tx: Prisma.TransactionClient, warehouseId: string, variantId: string) {
  const balance = await tx.inventoryBalance.upsert({
    where: { warehouseId_variantId: { warehouseId, variantId } },
    create: { warehouseId, variantId, onHand: 0, reserved: 0, minimumQuantity: 0 },
    update: {},
    select: { id: true },
  });

  await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "InventoryBalance" WHERE "id" = ${balance.id} FOR UPDATE
  `);

  return tx.inventoryBalance.findUniqueOrThrow({ where: { id: balance.id } });
}

async function loadActor(tx: Prisma.TransactionClient, actorUserId: string) {
  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!actor || !actor.isActive) {
    movementError("المستخدم المنفذ غير موجود أو غير نشط.", "STOCK_MOVEMENT_ACTOR_INVALID", 403);
  }
  return actor;
}

async function createMovementAudit(
  tx: Prisma.TransactionClient,
  actor: { id: string; name: string; email: string },
  movement: {
    id: string;
    type: MovementType;
    direction: MovementDirection;
    quantity: Prisma.Decimal;
    balanceBefore: Prisma.Decimal;
    balanceAfter: Prisma.Decimal;
    unitCost: Prisma.Decimal | null;
    totalCost: Prisma.Decimal | null;
    reason: string;
    reference: string;
    warehouseId: string;
    variantId: string;
    sku: string;
    productName: string;
  },
) {
  await tx.auditLog.create({
    data: {
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: movement.type === "REVERSAL" ? "STOCK_MOVEMENT_REVERSED" : "STOCK_MOVEMENT_CREATED",
      entityType: "STOCK_MOVEMENT",
      entityId: movement.id,
      summary: `${movementLabel(movement.type, movement.direction)} ${fixed(movement.quantity)} للمتغير ${movement.sku}.`,
      beforeData: {
        variantId: movement.variantId,
        sku: movement.sku,
        productName: movement.productName,
        warehouseId: movement.warehouseId,
        onHand: fixed(movement.balanceBefore),
      },
      afterData: {
        type: movement.type,
        direction: movement.direction,
        quantity: fixed(movement.quantity),
        reason: movement.reason,
        reference: movement.reference,
        onHand: fixed(movement.balanceAfter),
        unitCost: fixedUnitCost(movement.unitCost),
        totalCost: fixedMoney(movement.totalCost),
      },
    },
  });
}

export async function createStockMovement(input: CreateStockMovementInput, actorUserId: string) {
  const prisma = getPrismaClient();
  const quantity = new Prisma.Decimal(input.quantity);

  return prisma.$transaction(async (tx) => {
    const warehouse = await findPrimaryWarehouse(tx);
    const variant = await tx.productVariant.findUnique({
      where: { id: input.variantId },
      select: { id: true, sku: true, product: { select: { name: true } } },
    });
    if (!variant) movementError("المتغير المطلوب غير موجود.", "STOCK_MOVEMENT_VARIANT_NOT_FOUND", 404);

    const balance = await lockInventoryBalance(tx, warehouse.id, variant.id);
    const before = balance.onHand;
    const reserved = balance.reserved;
    const direction = input.direction;
    const after = direction === "IN" ? before.plus(quantity) : before.minus(quantity);
    const unitCost = balance.movingAverageUnitCost;
    const nextAverageCost = after.isZero() ? null : balance.movingAverageUnitCost;
    const totalCost = calculateMovementTotalCost(quantity, unitCost);

    if (after.isNegative()) {
      movementError("لا يمكن صرف كمية أكبر من الرصيد الفعلي.", "INSUFFICIENT_ON_HAND_STOCK", 409);
    }
    if (after.greaterThan(MAX_INVENTORY_QUANTITY)) {
      movementError("الرصيد الناتج يتجاوز السعة الرقمية المسموح بها للمخزون.", "STOCK_BALANCE_LIMIT_EXCEEDED", 409);
    }
    if (after.lessThan(reserved)) {
      movementError("لا يمكن خفض الرصيد الفعلي عن الكمية المحجوزة.", "INSUFFICIENT_AVAILABLE_STOCK", 409);
    }

    const actor = await loadActor(tx, actorUserId);
    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: { onHand: after, movingAverageUnitCost: nextAverageCost },
    });
    const movement = await tx.stockMovement.create({
      data: {
        warehouseId: warehouse.id,
        variantId: variant.id,
        productName: variant.product.name,
        sku: variant.sku,
        type: input.type,
        direction,
        quantity,
        balanceBefore: before,
        balanceAfter: after,
        unitCost,
        totalCost,
        reason: input.reason,
        reference: input.reference,
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
      select: { id: true, type: true, direction: true, quantity: true, balanceBefore: true, balanceAfter: true, unitCost: true, totalCost: true, reason: true, reference: true, createdAt: true },
    });

    await createMovementAudit(tx, actor, {
      ...movement,
      warehouseId: warehouse.id,
      variantId: variant.id,
      sku: variant.sku,
      productName: variant.product.name,
    });

    return {
      movement: {
        ...movement,
        quantity: fixed(movement.quantity),
        balanceBefore: fixed(movement.balanceBefore),
        balanceAfter: fixed(movement.balanceAfter),
        unitCost: fixedUnitCost(movement.unitCost),
        totalCost: fixedMoney(movement.totalCost),
        label: movementLabel(movement.type, movement.direction),
        sku: variant.sku,
        productName: variant.product.name,
        actorName: actor.name,
        reversalOfMovementId: null,
        reversedByMovementId: null,
        canReverse: true,
      },
      balance: {
        variantId: variant.id,
        onHand: fixed(after),
        reserved: fixed(reserved),
        available: fixed(after.minus(reserved)),
        minimumQuantity: fixed(balance.minimumQuantity),
        movingAverageUnitCost: fixedUnitCost(nextAverageCost),
        inventoryValue: fixedMoney(calculateInventoryValue(after, nextAverageCost)),
      },
    };
  });
}

export async function reverseStockMovement(movementId: string, reason: string, actorUserId: string) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const warehouse = await findPrimaryWarehouse(tx);
    const original = await tx.stockMovement.findFirst({
      where: { id: movementId, warehouseId: warehouse.id },
      select: {
        id: true,
        type: true,
        direction: true,
        quantity: true,
        unitCost: true,
        reference: true,
        variantId: true,
        variant: { select: { sku: true, product: { select: { name: true } } } },
      },
    });
    if (!original) movementError("حركة المخزون المطلوبة غير موجودة.", "STOCK_MOVEMENT_NOT_FOUND", 404);
    if (original.type === "REVERSAL") {
      movementError("لا يمكن عكس حركة عكسية؛ أنشئ حركة تصحيح جديدة.", "STOCK_MOVEMENT_REVERSAL_NOT_ALLOWED", 409);
    }

    const balance = await lockInventoryBalance(tx, warehouse.id, original.variantId);
    const refreshedOriginal = await tx.stockMovement.findUniqueOrThrow({
      where: { id: original.id },
      select: { id: true, type: true, direction: true, quantity: true, reference: true, reversal: { select: { id: true } } },
    });
    if (refreshedOriginal.reversal) {
      movementError("تم عكس هذه الحركة بالفعل. لا يمكن عكسها مرة أخرى.", "STOCK_MOVEMENT_ALREADY_REVERSED", 409);
    }

    const direction: MovementDirection = original.direction === "IN" ? "OUT" : "IN";
    const before = balance.onHand;
    const after = direction === "IN" ? before.plus(original.quantity) : before.minus(original.quantity);
    const restoredCost = original.unitCost ?? (before.greaterThan(0) ? balance.movingAverageUnitCost : null);
    const unitCost = direction === "OUT" ? balance.movingAverageUnitCost : restoredCost;
    const nextAverageCost = direction === "IN"
      ? (unitCost === null ? null : calculateMovingWeightedAverageCost({
          existingQuantity: before,
          existingUnitCost: balance.movingAverageUnitCost,
          incomingQuantity: original.quantity,
          incomingUnitCost: unitCost,
        }))
      : (after.isZero() ? null : balance.movingAverageUnitCost);
    const totalCost = calculateMovementTotalCost(original.quantity, unitCost);
    if (after.isNegative()) {
      movementError("لا يمكن عكس الحركة لأن الرصيد الحالي لا يسمح بإعادة الكمية المصروفة.", "STOCK_REVERSAL_INSUFFICIENT_STOCK", 409);
    }
    if (after.greaterThan(MAX_INVENTORY_QUANTITY)) {
      movementError("عكس الحركة سيتجاوز السعة الرقمية المسموح بها للمخزون.", "STOCK_BALANCE_LIMIT_EXCEEDED", 409);
    }
    if (after.lessThan(balance.reserved)) {
      movementError("لا يمكن عكس الحركة لأن ذلك سيخفض الرصيد عن الكمية المحجوزة.", "STOCK_REVERSAL_RESERVED_CONFLICT", 409);
    }

    const actor = await loadActor(tx, actorUserId);
    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: { onHand: after, movingAverageUnitCost: nextAverageCost },
    });
    const movement = await tx.stockMovement.create({
      data: {
        warehouseId: warehouse.id,
        variantId: original.variantId,
        productName: original.variant.product.name,
        sku: original.variant.sku,
        type: "REVERSAL",
        direction,
        quantity: original.quantity,
        balanceBefore: before,
        balanceAfter: after,
        unitCost,
        totalCost,
        reason,
        reference: `REV:${original.reference}`.slice(0, 120),
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        reversalOfMovementId: original.id,
      },
      select: { id: true, type: true, direction: true, quantity: true, balanceBefore: true, balanceAfter: true, unitCost: true, totalCost: true, reason: true, reference: true, createdAt: true },
    });

    await createMovementAudit(tx, actor, {
      ...movement,
      warehouseId: warehouse.id,
      variantId: original.variantId,
      sku: original.variant.sku,
      productName: original.variant.product.name,
    });

    return {
      movement: {
        ...movement,
        quantity: fixed(movement.quantity),
        balanceBefore: fixed(movement.balanceBefore),
        balanceAfter: fixed(movement.balanceAfter),
        unitCost: fixedUnitCost(movement.unitCost),
        totalCost: fixedMoney(movement.totalCost),
        label: movementLabel(movement.type, movement.direction),
        sku: original.variant.sku,
        productName: original.variant.product.name,
        actorName: actor.name,
        reversalOfMovementId: original.id,
        reversedByMovementId: null,
        canReverse: false,
      },
      balance: {
        variantId: original.variantId,
        onHand: fixed(after),
        reserved: fixed(balance.reserved),
        available: fixed(after.minus(balance.reserved)),
        minimumQuantity: fixed(balance.minimumQuantity),
        movingAverageUnitCost: fixedUnitCost(nextAverageCost),
        inventoryValue: fixedMoney(calculateInventoryValue(after, nextAverageCost)),
      },
    };
  });
}

export async function listPrimaryWarehouseStockMovements(limit = 100) {
  const prisma = getPrismaClient();
  const warehouse = await findPrimaryWarehouse(prisma);
  const movements = await prisma.stockMovement.findMany({
    where: { warehouseId: warehouse.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(limit, 1), 200),
    select: {
      id: true,
      type: true,
      direction: true,
      quantity: true,
      balanceBefore: true,
      balanceAfter: true,
      unitCost: true,
      totalCost: true,
      reason: true,
      reference: true,
      actorName: true,
      createdAt: true,
      sku: true,
      productName: true,
      reversalOfMovementId: true,
      reversal: { select: { id: true } },
    },
  });

  return movements.map((movement) => ({
    id: movement.id,
    type: movement.type,
    direction: movement.direction,
    label: movementLabel(movement.type, movement.direction),
    quantity: fixed(movement.quantity),
    balanceBefore: fixed(movement.balanceBefore),
    balanceAfter: fixed(movement.balanceAfter),
    unitCost: fixedUnitCost(movement.unitCost),
    totalCost: fixedMoney(movement.totalCost),
    reason: movement.reason,
    reference: movement.reference,
    actorName: movement.actorName,
    createdAt: movement.createdAt.toISOString(),
    sku: movement.sku,
    productName: movement.productName,
    reversalOfMovementId: movement.reversalOfMovementId,
    reversedByMovementId: movement.reversal?.id ?? null,
    canReverse: movement.type !== "REVERSAL" && !movement.reversal,
  }));
}
