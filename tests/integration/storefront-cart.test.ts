import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { testAuth, testPrisma } from "../helpers/auth.test-config";
import {
  addCustomerCartItem,
  clearCustomerCart,
  getCustomerCart,
  mergeCustomerCartItems,
  previewGuestCartItems,
  replaceCustomerCartItem,
  removeCustomerCartItem,
  updateCustomerCartItem,
} from "../../src/modules/storefront/cart";

const createdUserIds = new Set<string>();
const createdCategoryIds = new Set<string>();
const createdProductIds = new Set<string>();
const createdVariantIds = new Set<string>();
const createdBalanceIds = new Set<string>();

async function createUser() {
  const result = await testAuth.api.signUpEmail({
    body: { name: "عميل سلة اختبار", email: `nasq-cart-${randomUUID()}@example.test`, password: "Nasq-Customer-Password-2026!" },
  });
  createdUserIds.add(result.user.id);
  return result.user.id;
}

async function createCartProduct(options?: { published?: boolean; stock?: number; reserved?: number }) {
  const suffix = randomUUID();
  const categoryId = `cart-int-category-${suffix}`;
  const productId = `cart-int-product-${suffix}`;
  const variantId = `cart-int-variant-${suffix}`;
  createdCategoryIds.add(categoryId);
  createdProductIds.add(productId);
  createdVariantIds.add(variantId);
  const warehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } }, select: { id: true },
  });
  await testPrisma.category.create({ data: { id: categoryId, name: "تصنيف سلة", slug: `cart-int-category-${suffix}`, isActive: true } });
  await testPrisma.product.create({ data: {
    id: productId, name: "قميص سلة الاختبار", slug: `cart-int-product-${suffix}`, categoryId,
    basePrice: "350.00", isActive: true, isPublished: options?.published ?? true,
  } });
  await testPrisma.productVariant.create({ data: {
    id: variantId, productId, sku: `CART-INT-${suffix.slice(0, 8).toUpperCase()}`,
    combinationKey: `cart-int-${suffix}`, priceOverride: "399.50", isActive: true,
  } });
  const balance = await testPrisma.inventoryBalance.create({ data: {
    warehouseId: warehouse.id, variantId, onHand: String(options?.stock ?? 7),
    reserved: String(options?.reserved ?? 2), minimumQuantity: "0.000",
  } });
  createdBalanceIds.add(balance.id);
  return { productId, variantId };
}

describe("customer shopping cart", () => {
  afterEach(async () => {
    for (const userId of createdUserIds) await testPrisma.user.deleteMany({ where: { id: userId } });
    for (const balanceId of createdBalanceIds) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
    for (const variantId of createdVariantIds) await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
    for (const productId of createdProductIds) await testPrisma.product.deleteMany({ where: { id: productId } });
    for (const categoryId of createdCategoryIds) await testPrisma.category.deleteMany({ where: { id: categoryId } });
    createdUserIds.clear(); createdBalanceIds.clear(); createdVariantIds.clear(); createdProductIds.clear(); createdCategoryIds.clear();
  });

  afterAll(async () => { await testPrisma.$disconnect(); });

  it("merges repeated additions and recalculates price and available stock", async () => {
    const userId = await createUser();
    const { variantId } = await createCartProduct();
    const stockBefore = await testPrisma.inventoryBalance.findFirstOrThrow({ where: { variantId }, select: { onHand: true, reserved: true } });
    await addCustomerCartItem(userId, { variantId, quantity: 2 });
    const cart = await addCustomerCartItem(userId, { variantId, quantity: 2 });

    expect(cart.itemCount).toBe(4);
    expect(cart.lineCount).toBe(1);
    expect(cart.items[0]).toMatchObject({ quantity: 4, unitPrice: "399.50", availableQuantity: 5, isQuantityAvailable: true });
    expect(cart.subtotal).toBe("1598.00");
    const stockAfter = await testPrisma.inventoryBalance.findFirstOrThrow({ where: { variantId }, select: { onHand: true, reserved: true } });
    expect(stockAfter.onHand.toString()).toBe(stockBefore.onHand.toString());
    expect(stockAfter.reserved.toString()).toBe(stockBefore.reserved.toString());
    await expect(addCustomerCartItem(userId, { variantId, quantity: 2 })).rejects.toMatchObject({ code: "CART_INSUFFICIENT_STOCK", statusCode: 409 });
    await expect(updateCustomerCartItem(userId, variantId, 6)).rejects.toMatchObject({ code: "CART_INSUFFICIENT_STOCK", statusCode: 409 });

    const updated = await updateCustomerCartItem(userId, variantId, 5);
    expect(updated.items[0]).toMatchObject({ quantity: 5, lineTotal: "1997.50" });
  });

  it("previews guest cart items without persistence and merges them into the signed-in customer cart", async () => {
    const userId = await createUser();
    const otherUserId = await createUser();
    const { variantId } = await createCartProduct();
    const preview = await previewGuestCartItems([{ variantId, quantity: 2 }]);
    expect(preview.items[0]).toMatchObject({ variantId, quantity: 2, isAvailable: true });
    expect(await testPrisma.customerCart.count()).toBe(0);

    await addCustomerCartItem(userId, { variantId, quantity: 1 });
    const merged = await mergeCustomerCartItems(userId, [{ variantId, quantity: 2 }]);
    expect(merged.cart.items[0].quantity).toBe(3);
    expect(merged.mergedVariantIds).toEqual([variantId]);
    expect((await getCustomerCart(otherUserId)).itemCount).toBe(0);
  });

  it("isolates customer carts and supports remove and clear operations", async () => {
    const userId = await createUser();
    const otherUserId = await createUser();
    const first = await createCartProduct();
    const second = await createCartProduct();
    await addCustomerCartItem(userId, { variantId: first.variantId, quantity: 1 });
    await addCustomerCartItem(userId, { variantId: second.variantId, quantity: 2 });

    expect((await getCustomerCart(otherUserId)).itemCount).toBe(0);
    const afterRemove = await removeCustomerCartItem(userId, first.variantId);
    expect(afterRemove.items.map((item) => item.variantId)).toEqual([second.variantId]);
    const afterClear = await clearCustomerCart(userId);
    expect(afterClear).toMatchObject({ itemCount: 0, lineCount: 0, subtotal: "0.00" });
  });

  it("replaces a cart line with another size or color from the same product", async () => {
    const userId = await createUser();
    const product = await createCartProduct();
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } }, select: { id: true },
    });
    const nextVariantId = `cart-int-replacement-${randomUUID()}`;
    createdVariantIds.add(nextVariantId);
    await testPrisma.productVariant.create({ data: {
      id: nextVariantId, productId: product.productId, sku: `CART-REP-${randomUUID().slice(0, 8).toUpperCase()}`,
      combinationKey: `cart-int-rep-${randomUUID()}`, priceOverride: "410.00", isActive: true,
    } });
    const balance = await testPrisma.inventoryBalance.create({ data: {
      warehouseId: warehouse.id, variantId: nextVariantId, onHand: "6.000", reserved: "1.000", minimumQuantity: "0.000",
    } });
    createdBalanceIds.add(balance.id);
    await addCustomerCartItem(userId, { variantId: product.variantId, quantity: 2 });

    const replaced = await replaceCustomerCartItem(userId, product.variantId, nextVariantId);
    expect(replaced.itemCount).toBe(2);
    expect(replaced.items).toHaveLength(1);
    expect(replaced.items[0]).toMatchObject({ variantId: nextVariantId, quantity: 2, unitPrice: "410.00" });
    await expect(replaceCustomerCartItem(userId, nextVariantId, product.variantId)).resolves.toMatchObject({ itemCount: 2 });
  });

  it("does not add unpublished products or expose them in guest cart previews", async () => {
    const userId = await createUser();
    const { variantId } = await createCartProduct({ published: false });
    await expect(addCustomerCartItem(userId, { variantId, quantity: 1 })).rejects.toMatchObject({ code: "CART_ITEM_UNAVAILABLE" });
    const preview = await previewGuestCartItems([{ variantId, quantity: 1 }]);
    expect(preview.items).toHaveLength(0);
    expect(preview.invalidVariantIds).toEqual([variantId]);
  });
});
