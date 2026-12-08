import "server-only";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { CartItemInput } from "./cart-validation";

const MAX_CART_LINES = 50;
const MAX_CART_QUANTITY = 99;

const CART_VARIANT_SELECT = {
  id: true,
  sku: true,
  isActive: true,
  priceOverride: true,
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      isPublished: true,
      basePrice: true,
      category: { select: { name: true, isActive: true } },
      images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 1, select: { id: true } },
    },
  },
  attributeValues: {
    orderBy: { attributeId: "asc" },
    select: {
      attributeValue: { select: { value: true, attribute: { select: { name: true, key: true } } } },
    },
  },
  inventoryBalances: {
    where: { warehouse: { isActive: true, branch: { isActive: true } } },
    select: { onHand: true, reserved: true },
  },
} satisfies Prisma.ProductVariantSelect;

type CartVariant = Prisma.ProductVariantGetPayload<{ select: typeof CART_VARIANT_SELECT }>;

const CART_VARIANT_OPTION_SELECT = {
  id: true,
  productId: true,
  sku: true,
  isActive: true,
  priceOverride: true,
  product: { select: { basePrice: true, isActive: true, isPublished: true, category: { select: { isActive: true } } } },
  attributeValues: {
    orderBy: { attributeId: "asc" },
    select: { attributeValue: { select: { value: true, attribute: { select: { name: true, key: true } } } } },
  },
  inventoryBalances: {
    where: { warehouse: { isActive: true, branch: { isActive: true } } },
    select: { onHand: true, reserved: true },
  },
} satisfies Prisma.ProductVariantSelect;

type CartVariantOption = Prisma.ProductVariantGetPayload<{ select: typeof CART_VARIANT_OPTION_SELECT }>;

const CART_INCLUDE = {
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { variant: { select: CART_VARIANT_SELECT } },
  },
} satisfies Prisma.CustomerCartInclude;

function cartError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function availableQuantity(variant: CartVariant): number {
  const available = variant.inventoryBalances.reduce((total, balance) =>
    total + Math.max(0, balance.onHand.toNumber() - balance.reserved.toNumber()), 0);
  return Math.max(0, Math.floor(available));
}

function currentPrice(variant: CartVariant): Prisma.Decimal {
  return variant.priceOverride ?? variant.product.basePrice;
}

function lineDto(variant: CartVariant, quantity: number) {
  const price = currentPrice(variant);
  const available = availableQuantity(variant);
  const activeProduct = variant.product.isActive && variant.product.isPublished && variant.product.category.isActive;
  const isAvailable = activeProduct && variant.isActive && available > 0;
  const image = variant.product.images[0];
  return {
    variantId: variant.id,
    productId: variant.product.id,
    productName: variant.product.name,
    productSlug: variant.product.slug,
    categoryName: variant.product.category.name,
    imageUrl: image ? `/api/catalog/products/${variant.product.id}/images/${image.id}` : null,
    sku: variant.sku,
    attributes: variant.attributeValues.map((link) => ({
      name: link.attributeValue.attribute.name,
      key: link.attributeValue.attribute.key,
      value: link.attributeValue.value,
    })),
    unitPrice: price.toFixed(2),
    quantity,
    availableQuantity: available,
    isAvailable,
    isQuantityAvailable: isAvailable && quantity <= available,
    variantOptions: [] as Array<{ variantId: string; label: string; attributes: Array<{ name: string; key: string; value: string }>; unitPrice: string; availableQuantity: number; isAvailable: boolean }>,
    lineTotal: price.mul(quantity).toFixed(2),
  };
}

async function getCurrencyCode(tx: Pick<Prisma.TransactionClient, "storeSettings">): Promise<string> {
  const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
  const candidate = settings?.currencyCode?.trim().toUpperCase();
  return candidate && /^[A-Z]{3}$/.test(candidate) ? candidate : "EGP";
}

function mapVariantOption(variant: CartVariantOption) {
  const available = Math.max(0, Math.floor(variant.inventoryBalances.reduce((total, balance) =>
    total + Math.max(0, balance.onHand.toNumber() - balance.reserved.toNumber()), 0)));
  const attributes = variant.attributeValues.map((link) => ({
    name: link.attributeValue.attribute.name,
    key: link.attributeValue.attribute.key,
    value: link.attributeValue.value,
  }));
  return {
    variantId: variant.id,
    label: attributes.map((attribute) => attribute.value).join(" / ") || variant.sku,
    attributes,
    unitPrice: (variant.priceOverride ?? variant.product.basePrice).toFixed(2),
    availableQuantity: available,
    isAvailable: variant.isActive && variant.product.isActive && variant.product.isPublished && variant.product.category.isActive && available > 0,
  };
}

async function attachVariantOptions(
  tx: Pick<Prisma.TransactionClient, "productVariant">,
  lines: ReturnType<typeof lineDto>[],
) {
  const productIds = Array.from(new Set(lines.map((line) => line.productId)));
  if (!productIds.length) return lines;
  const variants = await tx.productVariant.findMany({
    where: { productId: { in: productIds }, isActive: true, product: { isActive: true, isPublished: true, category: { isActive: true } } },
    orderBy: [{ productId: "asc" }, { sku: "asc" }],
    select: CART_VARIANT_OPTION_SELECT,
  });
  const optionsByProduct = new Map<string, ReturnType<typeof mapVariantOption>[]>();
  for (const variant of variants) {
    const options = optionsByProduct.get(variant.productId) ?? [];
    options.push(mapVariantOption(variant));
    optionsByProduct.set(variant.productId, options);
  }
  return lines.map((line) => ({ ...line, variantOptions: optionsByProduct.get(line.productId) ?? [] }));
}

function summarize(lines: Awaited<ReturnType<typeof attachVariantOptions>>, currencyCode: string, invalidVariantIds: string[] = []) {
  const subtotal = lines.reduce((total, line) => total + Math.round(Number(line.lineTotal) * 100), 0);
  const discounts = 0;
  const itemCount = lines.reduce((total, line) => total + line.quantity, 0);
  return {
    items: lines,
    itemCount,
    lineCount: lines.length,
    subtotal: (subtotal / 100).toFixed(2),
    discounts: (discounts / 100).toFixed(2),
    total: ((subtotal - discounts) / 100).toFixed(2),
    currencyCode,
    invalidVariantIds,
    hasUnavailableItems: lines.some((line) => !line.isQuantityAvailable),
  };
}

async function cartSnapshot(tx: Pick<Prisma.TransactionClient, "customerCart" | "storeSettings" | "productVariant">, userId: string) {
  const [cart, currencyCode] = await Promise.all([
    tx.customerCart.findUnique({ where: { userId }, include: CART_INCLUDE }),
    getCurrencyCode(tx),
  ]);
  const rawLines = cart?.items.map((item) => lineDto(item.variant, item.quantity)) ?? [];
  const lines = await attachVariantOptions(tx, rawLines);
  return summarize(lines, currencyCode);
}

async function ensureCart(tx: Prisma.TransactionClient, userId: string) {
  return tx.customerCart.upsert({
    where: { userId },
    create: { userId },
    update: {},
    select: { id: true },
  });
}

async function loadVariant(tx: Prisma.TransactionClient, variantId: string) {
  return tx.productVariant.findUnique({ where: { id: variantId }, select: CART_VARIANT_SELECT });
}

function assertVariantCanBePurchased(variant: CartVariant | null): asserts variant is CartVariant {
  if (!variant || !variant.isActive || !variant.product.isActive || !variant.product.isPublished || !variant.product.category.isActive) {
    cartError("هذا المنتج أو المتغير لم يعد متاحًا في المتجر.", "CART_ITEM_UNAVAILABLE", 409);
  }
  if (availableQuantity(variant) < 1) {
    cartError("هذا المتغير غير متوفر حاليًا في المخزون.", "CART_ITEM_OUT_OF_STOCK", 409);
  }
}

export async function getCustomerCart(userId: string) {
  const prisma = getPrismaClient();
  return cartSnapshot(prisma, userId);
}

export async function addCustomerCartItem(userId: string, input: CartItemInput) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const variant = await loadVariant(tx, input.variantId);
    assertVariantCanBePurchased(variant);
    const cart = await ensureCart(tx, userId);
    const existing = await tx.customerCartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId: input.variantId } }, select: { id: true, quantity: true } });
    if (!existing) {
      const lineCount = await tx.customerCartItem.count({ where: { cartId: cart.id } });
      if (lineCount >= MAX_CART_LINES) cartError("لا يمكن أن تحتوي السلة على أكثر من 50 متغيرًا مختلفًا.", "CART_LINE_LIMIT_REACHED", 409);
    }
    const quantity = (existing?.quantity ?? 0) + input.quantity;
    const available = availableQuantity(variant);
    if (quantity > available || quantity > MAX_CART_QUANTITY) {
      cartError(`الكمية المطلوبة غير متاحة. المتاح حاليًا ${available.toLocaleString("ar-EG")} قطعة.`, "CART_INSUFFICIENT_STOCK", 409);
    }
    await tx.customerCartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: input.variantId } },
      create: { cartId: cart.id, variantId: input.variantId, quantity },
      update: { quantity },
    });
    return cartSnapshot(tx, userId);
  }, { isolationLevel: "Serializable" });
}

export async function updateCustomerCartItem(userId: string, variantId: string, quantity: number) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const cart = await tx.customerCart.findUnique({ where: { userId }, select: { id: true } });
    if (!cart) cartError("الصنف غير موجود في السلة.", "CART_ITEM_NOT_FOUND", 404);
    const existing = await tx.customerCartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId } }, select: { id: true } });
    if (!existing) cartError("الصنف غير موجود في السلة.", "CART_ITEM_NOT_FOUND", 404);
    const variant = await loadVariant(tx, variantId);
    assertVariantCanBePurchased(variant);
    const available = availableQuantity(variant);
    if (quantity > available) cartError(`الكمية المطلوبة غير متاحة. المتاح حاليًا ${available.toLocaleString("ar-EG")} قطعة.`, "CART_INSUFFICIENT_STOCK", 409);
    await tx.customerCartItem.update({ where: { id: existing.id }, data: { quantity } });
    return cartSnapshot(tx, userId);
  }, { isolationLevel: "Serializable" });
}

export async function removeCustomerCartItem(userId: string, variantId: string) {
  const prisma = getPrismaClient();
  await prisma.customerCartItem.deleteMany({ where: { cart: { userId }, variantId } });
  return getCustomerCart(userId);
}

export async function clearCustomerCart(userId: string) {
  const prisma = getPrismaClient();
  await prisma.customerCartItem.deleteMany({ where: { cart: { userId } } });
  return getCustomerCart(userId);
}

export async function mergeCustomerCartItems(userId: string, items: CartItemInput[]) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const cart = await ensureCart(tx, userId);
    const mergedVariantIds: string[] = [];
    const skippedVariantIds: string[] = [];
    const adjustedVariantIds: string[] = [];
    let cartLineCount = await tx.customerCartItem.count({ where: { cartId: cart.id } });

    for (const input of items) {
      const variant = await loadVariant(tx, input.variantId);
      if (!variant || !variant.isActive || !variant.product.isActive || !variant.product.isPublished || !variant.product.category.isActive) {
        skippedVariantIds.push(input.variantId);
        continue;
      }
      const available = availableQuantity(variant);
      if (available < 1) {
        skippedVariantIds.push(input.variantId);
        continue;
      }
      const existing = await tx.customerCartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId: input.variantId } }, select: { quantity: true } });
      if (!existing) {
        if (cartLineCount >= MAX_CART_LINES) {
          skippedVariantIds.push(input.variantId);
          continue;
        }
        cartLineCount += 1;
      }
      const combinedQuantity = (existing?.quantity ?? 0) + input.quantity;
      const requested = Math.min(MAX_CART_QUANTITY, combinedQuantity);
      const quantity = Math.min(requested, available);
      if (combinedQuantity > MAX_CART_QUANTITY || quantity < requested) adjustedVariantIds.push(input.variantId);
      await tx.customerCartItem.upsert({
        where: { cartId_variantId: { cartId: cart.id, variantId: input.variantId } },
        create: { cartId: cart.id, variantId: input.variantId, quantity },
        update: { quantity },
      });
      mergedVariantIds.push(input.variantId);
    }

    return {
      cart: await cartSnapshot(tx, userId),
      mergedVariantIds,
      skippedVariantIds,
      adjustedVariantIds,
    };
  }, { isolationLevel: "Serializable" });
}

export async function replaceCustomerCartItem(userId: string, currentVariantId: string, newVariantId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const cart = await tx.customerCart.findUnique({ where: { userId }, select: { id: true } });
    if (!cart) cartError("الصنف غير موجود في السلة.", "CART_ITEM_NOT_FOUND", 404);
    const current = await tx.customerCartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId: currentVariantId } },
      select: { id: true, quantity: true },
    });
    if (!current) cartError("الصنف غير موجود في السلة.", "CART_ITEM_NOT_FOUND", 404);
    if (currentVariantId === newVariantId) return cartSnapshot(tx, userId);

    const [currentVariant, nextVariant] = await Promise.all([
      loadVariant(tx, currentVariantId),
      loadVariant(tx, newVariantId),
    ]);
    if (!currentVariant || !nextVariant || currentVariant.product.id !== nextVariant.product.id) {
      cartError("لا يمكن استبدال الصنف بمتغير تابع لمنتج آخر.", "CART_REPLACEMENT_INVALID", 400);
    }
    assertVariantCanBePurchased(nextVariant);
    const existingTarget = await tx.customerCartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId: newVariantId } },
      select: { id: true, quantity: true },
    });
    const nextQuantity = current.quantity + (existingTarget?.quantity ?? 0);
    const available = availableQuantity(nextVariant);
    if (nextQuantity > available || nextQuantity > MAX_CART_QUANTITY) {
      cartError(`الكمية المطلوبة من المتغير البديل غير متاحة. المتاح حاليًا ${available.toLocaleString("ar-EG")} قطعة.`, "CART_INSUFFICIENT_STOCK", 409);
    }
    await tx.customerCartItem.delete({ where: { id: current.id } });
    await tx.customerCartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: newVariantId } },
      create: { cartId: cart.id, variantId: newVariantId, quantity: nextQuantity },
      update: { quantity: nextQuantity },
    });
    return cartSnapshot(tx, userId);
  }, { isolationLevel: "Serializable" });
}

export async function previewGuestCartItems(items: CartItemInput[]) {
  const prisma = getPrismaClient();
  const [variants, currencyCode] = await Promise.all([
    prisma.productVariant.findMany({ where: { id: { in: items.map((item) => item.variantId) }, isActive: true, product: { isActive: true, isPublished: true, category: { isActive: true } } }, select: CART_VARIANT_SELECT }),
    getCurrencyCode(prisma),
  ]);
  const variantsById = new Map(variants.map((variant) => [variant.id, variant]));
  const rawLines = items.flatMap((item) => {
    const variant = variantsById.get(item.variantId);
    return variant ? [lineDto(variant, item.quantity)] : [];
  });
  const lines = await attachVariantOptions(prisma, rawLines);
  const invalidVariantIds = items.filter((item) => !variantsById.has(item.variantId)).map((item) => item.variantId);
  return summarize(lines, currencyCode, invalidVariantIds);
}
