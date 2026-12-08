import "server-only";
import { Prisma } from "../../generated/prisma/client";
import type { Prisma as PrismaTypes } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { UpdateMinimumQuantityInput } from "./inventory-validation";
import {
  calculateAvailableQuantity,
  getInventoryStockStatus,
  type InventoryStockStatus,
} from "./inventory-calculations";
import { calculateInventoryValue } from "./cost-calculations";

function inventoryError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

type WarehouseReader = Pick<PrismaTypes.TransactionClient, "warehouse">;

export async function findPrimaryWarehouse(client: WarehouseReader) {
  const warehouse = await client.warehouse.findFirst({
    where: {
      isPrimary: true,
      isActive: true,
      branch: { isPrimary: true, isActive: true },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      branch: { select: { id: true, code: true, name: true } },
    },
  });

  if (!warehouse) {
    inventoryError(
      "لم يتم العثور على المخزن الأساسي النشط. راجع إعدادات الفرع والمخزن الأوليين.",
      "PRIMARY_WAREHOUSE_NOT_CONFIGURED",
      503,
    );
  }
  return warehouse;
}

function decimalString(value: Prisma.Decimal | null | undefined): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(3);
}

export interface WarehouseInventoryItem {
  productId: string;
  productName: string;
  productIsActive: boolean;
  productIsPublished: boolean;
  categoryName: string;
  variantId: string;
  sku: string;
  barcode: string | null;
  variantIsActive: boolean;
  attributes: Array<{ name: string; value: string }>;
  onHand: string;
  reserved: string;
  available: string;
  minimumQuantity: string;
  movingAverageUnitCost: string | null;
  inventoryValue: string | null;
  stockStatus: InventoryStockStatus;
}

export async function listPrimaryWarehouseInventory() {
  const prisma = getPrismaClient();
  const warehouse = await findPrimaryWarehouse(prisma);
  const variants = await prisma.productVariant.findMany({
    orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
    select: {
      id: true,
      sku: true,
      barcode: true,
      isActive: true,
      product: {
        select: {
          id: true,
          name: true,
          isActive: true,
          isPublished: true,
          category: { select: { name: true } },
        },
      },
      attributeValues: {
        orderBy: { attributeId: "asc" },
        select: {
          attributeValue: {
            select: {
              value: true,
              attribute: { select: { name: true } },
            },
          },
        },
      },
      inventoryBalances: {
        where: { warehouseId: warehouse.id },
        take: 1,
        select: { onHand: true, reserved: true, minimumQuantity: true, movingAverageUnitCost: true },
      },
    },
  });

  const items: WarehouseInventoryItem[] = variants.map((variant) => {
    const balance = variant.inventoryBalances[0];
    const onHand = decimalString(balance?.onHand);
    const reserved = decimalString(balance?.reserved);
    const minimumQuantity = decimalString(balance?.minimumQuantity);
    const available = calculateAvailableQuantity(onHand, reserved);
    const movingAverageUnitCost = balance?.movingAverageUnitCost?.toFixed(4) ?? null;
    const inventoryValue = calculateInventoryValue(onHand, balance?.movingAverageUnitCost ?? null)?.toFixed(2) ?? null;

    return {
      productId: variant.product.id,
      productName: variant.product.name,
      productIsActive: variant.product.isActive,
      productIsPublished: variant.product.isPublished,
      categoryName: variant.product.category.name,
      variantId: variant.id,
      sku: variant.sku,
      barcode: variant.barcode,
      variantIsActive: variant.isActive,
      attributes: variant.attributeValues.map((link) => ({
        name: link.attributeValue.attribute.name,
        value: link.attributeValue.value,
      })),
      onHand,
      reserved,
      available,
      minimumQuantity,
      movingAverageUnitCost,
      inventoryValue,
      stockStatus: getInventoryStockStatus(available, minimumQuantity),
    };
  });

  const totalOnHand = variants.reduce(
    (total, variant) => total.plus(variant.inventoryBalances[0]?.onHand ?? 0),
    new Prisma.Decimal(0),
  );
  const totalReserved = variants.reduce(
    (total, variant) => total.plus(variant.inventoryBalances[0]?.reserved ?? 0),
    new Prisma.Decimal(0),
  );
  const totalAvailable = totalOnHand.minus(totalReserved);
  const totalInventoryValue = items.reduce(
    (total, item) => total.plus(item.inventoryValue ?? 0),
    new Prisma.Decimal(0),
  );
  const unvaluedOnHand = items.reduce(
    (total, item) => total.plus(item.inventoryValue === null ? item.onHand : 0),
    new Prisma.Decimal(0),
  );
  const unvaluedVariantCount = items.filter((item) => item.inventoryValue === null && new Prisma.Decimal(item.onHand).greaterThan(0)).length;

  return {
    warehouse: {
      id: warehouse.id,
      code: warehouse.code,
      name: warehouse.name,
      branch: warehouse.branch,
    },
    summary: {
      totalVariants: items.length,
      inStockCount: items.filter((item) => item.stockStatus === "IN_STOCK").length,
      lowStockCount: items.filter((item) => item.stockStatus === "LOW_STOCK").length,
      outOfStockCount: items.filter((item) => item.stockStatus === "OUT_OF_STOCK").length,
      totalOnHand: totalOnHand.toFixed(3),
      totalReserved: totalReserved.toFixed(3),
      totalAvailable: totalAvailable.toFixed(3),
      totalInventoryValue: totalInventoryValue.toFixed(2),
      unvaluedOnHand: unvaluedOnHand.toFixed(3),
      unvaluedVariantCount,
      valuationComplete: unvaluedVariantCount === 0,
    },
    items,
  };
}

export async function updateVariantMinimumQuantity(
  variantId: string,
  input: UpdateMinimumQuantityInput,
  actorUserId: string,
) {
  const prisma = getPrismaClient();
  const minimumQuantity = new Prisma.Decimal(input.minimumQuantity);

  return prisma.$transaction(async (tx) => {
    const warehouse = await findPrimaryWarehouse(tx);
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        sku: true,
        product: { select: { name: true } },
      },
    });
    if (!variant) inventoryError("المتغير المطلوب غير موجود.", "INVENTORY_VARIANT_NOT_FOUND", 404);

    const existing = await tx.inventoryBalance.findUnique({
      where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } },
      select: { id: true, onHand: true, reserved: true, minimumQuantity: true, movingAverageUnitCost: true },
    });

    const balance = await tx.inventoryBalance.upsert({
      where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } },
      create: {
        warehouseId: warehouse.id,
        variantId,
        onHand: new Prisma.Decimal(0),
        reserved: new Prisma.Decimal(0),
        minimumQuantity,
      },
      update: { minimumQuantity },
      select: {
        id: true,
        onHand: true,
        reserved: true,
        minimumQuantity: true,
        movingAverageUnitCost: true,
      },
    });

    const actor = await tx.user.findUnique({
      where: { id: actorUserId },
      select: { name: true, email: true },
    });
    const onHand = balance.onHand.toFixed(3);
    const reserved = balance.reserved.toFixed(3);
    const available = calculateAvailableQuantity(onHand, reserved);
    const minimum = balance.minimumQuantity.toFixed(3);

    await tx.auditLog.create({
      data: {
        actorUserId,
        actorName: actor?.name ?? "مستخدم النظام",
        actorEmail: actor?.email ?? null,
        action: existing ? "INVENTORY_MINIMUM_UPDATED" : "INVENTORY_MINIMUM_SET",
        entityType: "INVENTORY_BALANCE",
        entityId: balance.id,
        summary: `تحديث الحد الأدنى للمتغير ${variant.sku} في ${warehouse.name}.`,
        beforeData: existing
          ? {
              minimumQuantity: existing.minimumQuantity.toFixed(3),
              onHand: existing.onHand.toFixed(3),
              reserved: existing.reserved.toFixed(3),
            }
          : undefined,
        afterData: {
          variantId,
          sku: variant.sku,
          productName: variant.product.name,
          warehouseId: warehouse.id,
          warehouseCode: warehouse.code,
          onHand,
          reserved,
          available,
          minimumQuantity: minimum,
        },
      },
    });

    return {
      id: balance.id,
      variantId,
      warehouseId: warehouse.id,
      onHand,
      reserved,
      available,
      minimumQuantity: minimum,
      movingAverageUnitCost: balance.movingAverageUnitCost?.toFixed(4) ?? null,
      inventoryValue: calculateInventoryValue(balance.onHand, balance.movingAverageUnitCost)?.toFixed(2) ?? null,
      stockStatus: getInventoryStockStatus(available, minimum),
    };
  });
}
