import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import type { Prisma as PrismaTypes } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type {
  AddAttributeValuesInput,
  CreateAttributeInput,
  GenerateVariantsInput,
  UpdateProductVariantInput,
} from "./variant-validation";
import type {
  AttributeListItem,
  ProductVariantListItem,
  ProductVariantManagementData,
} from "./variant-types";

function variantError(message: string, code = "VARIANT_VALIDATION_ERROR", statusCode = 400): never {
  throw new AppError(message, { code, statusCode });
}

function rethrowUniqueConstraint(
  error: unknown,
  message: string,
  code: string,
): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return variantError(message, code, 409);
  }
  throw error;
}

function makeAttributeKey(name: string): string {
  const normalized = name
    .normalize("NFKC")
    .toLocaleLowerCase("ar-EG")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return normalized || `attribute-${randomUUID().slice(0, 8)}`;
}

async function createUniqueAttributeKey(name: string, tx: PrismaTypes.TransactionClient) {
  const base = makeAttributeKey(name);
  let key = base;
  let suffix = 2;
  while (await tx.attribute.findUnique({ where: { key }, select: { id: true } })) {
    key = `${base.slice(0, 58)}-${suffix}`;
    suffix += 1;
  }
  return key;
}

async function writeVariantAudit(
  tx: PrismaTypes.TransactionClient,
  actorUserId: string,
  action: string,
  productId: string,
  summary: string,
  beforeData: PrismaTypes.InputJsonValue | null,
  afterData: PrismaTypes.InputJsonValue | null,
) {
  const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
  await tx.auditLog.create({
    data: {
      actorUserId,
      actorName: actor?.name ?? "مستخدم النظام",
      actorEmail: actor?.email ?? null,
      action,
      entityType: "PRODUCT",
      entityId: productId,
      summary,
      beforeData: beforeData ?? undefined,
      afterData: afterData ?? undefined,
    },
  });
}

export async function listAttributes(): Promise<AttributeListItem[]> {
  const rows = await getPrismaClient().attribute.findMany({
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      key: true,
      values: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { value: "asc" }],
        select: { id: true, value: true, sortOrder: true, isActive: true },
      },
    },
  });
  return rows;
}

export async function createAttribute(input: CreateAttributeInput, actorUserId: string) {
  const prisma = getPrismaClient();

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.attribute.findUnique({ where: { name: input.name }, select: { id: true } });
      if (existing) variantError("هذه الخاصية موجودة بالفعل.", "ATTRIBUTE_NAME_TAKEN", 409);

      const count = await tx.attribute.count();
      if (count >= 30) variantError("تم الوصول إلى الحد الأقصى للخصائص (30 خاصية).", "ATTRIBUTE_LIMIT_REACHED", 400);

      const key = await createUniqueAttributeKey(input.name, tx);
      const attribute = await tx.attribute.create({
        data: {
          name: input.name,
          key,
          values: {
            create: input.values.map((value, index) => ({ value, sortOrder: index })),
          },
        },
        select: {
          id: true,
          name: true,
          key: true,
          values: { select: { id: true, value: true, sortOrder: true, isActive: true } },
        },
      });

      const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
      await tx.auditLog.create({
        data: {
          actorUserId,
          actorName: actor?.name ?? "مستخدم النظام",
          actorEmail: actor?.email ?? null,
          action: "ATTRIBUTE_CREATED",
          entityType: "ATTRIBUTE",
          entityId: attribute.id,
          summary: `إنشاء خاصية ${attribute.name} بقيمها الأولية.`,
          afterData: { name: attribute.name, key: attribute.key, values: input.values },
        },
      });

      return { id: attribute.id };
    });
  } catch (error) {
    return rethrowUniqueConstraint(error, "اسم الخاصية أو مفتاحها مستخدم بالفعل.", "ATTRIBUTE_UNIQUE_CONSTRAINT");
  }
}


export async function addAttributeValues(
  attributeId: string,
  input: AddAttributeValuesInput,
  actorUserId: string,
) {
  const prisma = getPrismaClient();

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Attribute" WHERE "id" = ${attributeId} FOR UPDATE`;
      if (locked.length === 0) variantError("الخاصية المطلوبة غير موجودة.", "ATTRIBUTE_NOT_FOUND", 404);

      const attribute = await tx.attribute.findUnique({
        where: { id: attributeId },
        select: {
          id: true,
          name: true,
          values: { orderBy: { sortOrder: "desc" }, take: 1, select: { sortOrder: true } },
        },
      });
      if (!attribute) variantError("الخاصية المطلوبة غير موجودة.", "ATTRIBUTE_NOT_FOUND", 404);

      const duplicates = await tx.attributeValue.findMany({
        where: { attributeId, value: { in: input.values } },
        select: { value: true },
      });
      if (duplicates.length > 0) {
        variantError(`القيمة ${duplicates[0].value} موجودة بالفعل ضمن خاصية ${attribute.name}.`, "ATTRIBUTE_VALUE_TAKEN", 409);
      }

      const currentCount = await tx.attributeValue.count({ where: { attributeId } });
      if (currentCount + input.values.length > 60) {
        variantError("يمكن أن تحتوي الخاصية على 60 قيمة كحد أقصى.", "ATTRIBUTE_VALUE_LIMIT_REACHED", 400);
      }

      const firstSortOrder = (attribute.values[0]?.sortOrder ?? -1) + 1;
      await tx.attributeValue.createMany({
        data: input.values.map((value, index) => ({ attributeId, value, sortOrder: firstSortOrder + index })),
      });

      const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
      await tx.auditLog.create({
        data: {
          actorUserId,
          actorName: actor?.name ?? "مستخدم النظام",
          actorEmail: actor?.email ?? null,
          action: "ATTRIBUTE_VALUES_ADDED",
          entityType: "ATTRIBUTE",
          entityId: attributeId,
          summary: `إضافة ${input.values.length} قيمة إلى خاصية ${attribute.name}.`,
          afterData: { values: input.values },
        },
      });

      return { addedCount: input.values.length };
    });
  } catch (error) {
    return rethrowUniqueConstraint(error, "إحدى قيم الخاصية موجودة بالفعل.", "ATTRIBUTE_VALUE_TAKEN");
  }
}

function buildCombinations(axes: GenerateVariantsInput["axes"]) {
  let combinations: Array<Array<{ attributeId: string; valueId: string }>> = [[]];
  for (const axis of axes) {
    const expanded: Array<Array<{ attributeId: string; valueId: string }>> = [];
    for (const combination of combinations) {
      for (const valueId of axis.valueIds) {
        expanded.push([...combination, { attributeId: axis.attributeId, valueId }]);
      }
    }
    combinations = expanded;
  }
  return combinations.map((combination) => combination.sort((a, b) => a.attributeId.localeCompare(b.attributeId)));
}

function makeCombinationKey(combination: Array<{ attributeId: string; valueId: string }>) {
  return combination.map((item) => `${item.attributeId}=${item.valueId}`).join("|");
}

export async function getProductVariantManagement(productId: string): Promise<ProductVariantManagementData | null> {
  const product = await getPrismaClient().product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      name: true,
      slug: true,
      basePrice: true,
      variants: {
        orderBy: [{ createdAt: "asc" }, { sku: "asc" }],
        select: {
          id: true,
          sku: true,
          barcode: true,
          priceOverride: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          attributeValues: {
            orderBy: { attributeId: "asc" },
            select: {
              attributeId: true,
              attributeValueId: true,
              attributeValue: { select: { value: true, attribute: { select: { name: true } } } },
            },
          },
        },
      },
    },
  });
  if (!product) return null;

  const usedAttributeIds = Array.from(new Set(product.variants.flatMap((variant) => variant.attributeValues.map((link) => link.attributeId))));
  const productAttributes = usedAttributeIds.length === 0 ? [] : await getPrismaClient().attribute.findMany({
    where: { id: { in: usedAttributeIds } },
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      key: true,
      values: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { value: "asc" }],
        select: { id: true, value: true, sortOrder: true, isActive: true },
      },
    },
  });
  const variants: ProductVariantListItem[] = product.variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    barcode: variant.barcode,
    priceOverride: variant.priceOverride?.toFixed(2) ?? null,
    effectivePrice: (variant.priceOverride ?? product.basePrice).toFixed(2),
    isActive: variant.isActive,
    attributes: variant.attributeValues.map((link) => ({
      id: link.attributeId,
      name: link.attributeValue.attribute.name,
      valueId: link.attributeValueId,
      value: link.attributeValue.value,
    })),
    createdAt: variant.createdAt.toISOString(),
    updatedAt: variant.updatedAt.toISOString(),
  }));

  return {
    product: { id: product.id, name: product.name, slug: product.slug, basePrice: product.basePrice.toFixed(2) },
    productAttributes,
    variants,
  };
}

export async function generateProductVariants(
  productId: string,
  input: GenerateVariantsInput,
  actorUserId: string,
) {
  const prisma = getPrismaClient();

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize generation requests for the same product to protect sequence and combination uniqueness.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      if (locked.length === 0) variantError("المنتج المطلوب غير موجود.", "PRODUCT_NOT_FOUND", 404);

      const attributeIds = input.axes.map((axis) => axis.attributeId);
      const previousVariants = await tx.productVariant.findMany({
        where: { productId },
        select: { attributeValues: { select: { attributeId: true } } },
      });
      const previouslyLinked = new Set(previousVariants.flatMap((variant) => variant.attributeValues.map((link) => link.attributeId)));
      const requestedAttributeIds = new Set(attributeIds);

      const omittedAttributes = Array.from(previouslyLinked).filter((attributeId) => !requestedAttributeIds.has(attributeId));
      if (omittedAttributes.length > 0) {
        variantError(
          "لا يمكن تجاهل خاصية سبق ربطها بالمنتج. اختر قيمة واحدة على الأقل منها أو أكمل تركيباتها أولًا.",
          "PRODUCT_ATTRIBUTE_REQUIRED",
          400,
        );
      }

      const addedAttributes = Array.from(requestedAttributeIds).filter((attributeId) => !previouslyLinked.has(attributeId));
      if (previousVariants.length > 0 && addedAttributes.length > 0) {
        variantError(
          "تم تثبيت خصائص المنتج بعد إنشاء أول متغير. يمكنك إضافة قيم جديدة إلى الخصائص الحالية، لكن لا يمكن إضافة خاصية جديدة لهذا المنتج.",
          "PRODUCT_ATTRIBUTE_SET_LOCKED",
          409,
        );
      }

      if (previousVariants.length > 0) {
        const requestedSorted = Array.from(requestedAttributeIds).sort();
        const hasInconsistentVariant = previousVariants.some((variant) => {
          const variantAttributeIds = Array.from(new Set(variant.attributeValues.map((link) => link.attributeId))).sort();
          return variantAttributeIds.length !== requestedSorted.length || variantAttributeIds.some((id, index) => id !== requestedSorted[index]);
        });
        if (hasInconsistentVariant) {
          variantError(
            "تركيبات المنتج الحالية لا تستخدم مجموعة خصائص موحدة. راجع المتغيرات الحالية قبل إضافة تركيبات أخرى.",
            "PRODUCT_ATTRIBUTE_SET_INCONSISTENT",
            409,
          );
        }
      }

      const attributes = await tx.attribute.findMany({
        where: { id: { in: attributeIds } },
        select: { id: true, name: true },
      });
      if (attributes.length !== input.axes.length) variantError("إحدى الخصائص المحددة غير موجودة.", "ATTRIBUTE_NOT_FOUND", 404);

      for (const axis of input.axes) {
        const values = await tx.attributeValue.findMany({
          where: { id: { in: axis.valueIds }, attributeId: axis.attributeId, isActive: true },
          select: { id: true },
        });
        if (values.length !== axis.valueIds.length) {
          variantError("إحدى قيم الخصائص غير موجودة أو غير نشطة أو لا تتبع الخاصية المحددة.", "ATTRIBUTE_VALUE_INVALID", 400);
        }
      }

      const combinations = buildCombinations(input.axes);
      const keys = combinations.map(makeCombinationKey);
      const existing = await tx.productVariant.findMany({
        where: { productId, combinationKey: { in: keys } },
        select: { combinationKey: true },
      });
      const existingKeys = new Set(existing.map((variant) => variant.combinationKey));
      const pending = combinations.filter((combination) => !existingKeys.has(makeCombinationKey(combination)));
      let sequence = await tx.productVariant.count({ where: { productId } }) + 1;
      const createdIds: string[] = [];

      for (const combination of pending) {
        const sku = `NSQ-${productId.toUpperCase()}-${String(sequence).padStart(3, "0")}`;
        sequence += 1;
        const variant = await tx.productVariant.create({
          data: {
            productId,
            sku,
            combinationKey: makeCombinationKey(combination),
            attributeValues: {
              create: combination.map((item) => ({
                attributeId: item.attributeId,
                attributeValueId: item.valueId,
              })),
            },
          },
          select: { id: true },
        });
        createdIds.push(variant.id);
      }

      if (createdIds.length > 0) {
        await writeVariantAudit(
          tx,
          actorUserId,
          "PRODUCT_VARIANTS_GENERATED",
          productId,
          `توليد ${createdIds.length} متغيرًا جديدًا للمنتج.`,
          null,
          { createdCount: createdIds.length, attributeIds, combinationKeys: pending.map(makeCombinationKey) },
        );
      }

      return {
        createdCount: createdIds.length,
        existingCount: combinations.length - createdIds.length,
        totalRequested: combinations.length,
      };
    });
  } catch (error) {
    return rethrowUniqueConstraint(
      error,
      "تعذر إنشاء المتغير بسبب تعارض في SKU أو تركيبة موجودة بالفعل. أعد تحميل البيانات وحاول مرة أخرى.",
      "VARIANT_UNIQUE_CONSTRAINT",
    );
  }
}

export async function updateProductVariant(
  productId: string,
  variantId: string,
  input: UpdateProductVariantInput,
  actorUserId: string,
) {
  const prisma = getPrismaClient();

  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        select: { id: true, sku: true, barcode: true, priceOverride: true, isActive: true },
      });
      if (!current) variantError("المتغير المطلوب غير موجود.", "PRODUCT_VARIANT_NOT_FOUND", 404);

      if (input.barcode) {
        const duplicate = await tx.productVariant.findUnique({
          where: { barcode: input.barcode },
          select: { id: true },
        });
        if (duplicate && duplicate.id !== variantId) {
          variantError("هذا الباركود مستخدم بالفعل لمتغير آخر.", "VARIANT_BARCODE_TAKEN", 409);
        }
      }

      const updated = await tx.productVariant.update({
        where: { id: variantId },
        data: {
          barcode: input.barcode,
          priceOverride: input.priceOverride === undefined
            ? undefined
            : input.priceOverride === null
              ? null
              : new Prisma.Decimal(input.priceOverride),
          isActive: input.isActive,
        },
        select: { id: true, sku: true, barcode: true, priceOverride: true, isActive: true },
      });

      const beforeData = {
        sku: current.sku,
        barcode: current.barcode,
        priceOverride: current.priceOverride?.toFixed(2) ?? null,
        isActive: current.isActive,
      };
      const afterData = {
        sku: updated.sku,
        barcode: updated.barcode,
        priceOverride: updated.priceOverride?.toFixed(2) ?? null,
        isActive: updated.isActive,
      };
      await writeVariantAudit(
        tx,
        actorUserId,
        "PRODUCT_VARIANT_UPDATED",
        productId,
        `تحديث المتغير ${updated.sku}.`,
        beforeData,
        afterData,
      );

      return { id: updated.id };
    });
  } catch (error) {
    return rethrowUniqueConstraint(error, "هذا الباركود مستخدم بالفعل لمتغير آخر.", "VARIANT_BARCODE_TAKEN");
  }
}
