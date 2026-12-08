import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { testPrisma } from "../helpers/auth.test-config";
import { getPrismaClient } from "../../src/server/db/prisma";
import { getStorefrontOrderConfirmation, placeStorefrontOrder } from "../../src/modules/storefront/checkout";
import type { StorefrontCheckoutInput } from "../../src/modules/storefront/checkout-validation";

const createdOrders = new Set<string>();
const createdShippingOptions = new Set<string>();
const createdUsers = new Set<string>();
const createdBalances = new Set<string>();
const createdVariants = new Set<string>();
const createdProducts = new Set<string>();
const createdCategories = new Set<string>();

async function createProductFixture() {
  const suffix = randomUUID();
  const categoryId = `store-checkout-category-${suffix}`;
  const productId = `store-checkout-product-${suffix}`;
  const variantId = `store-checkout-variant-${suffix}`;
  createdCategories.add(categoryId);
  createdProducts.add(productId);
  createdVariants.add(variantId);

  const warehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true },
  });
  await testPrisma.category.create({ data: { id: categoryId, name: "تصنيف اختبار الدفع", slug: `store-checkout-category-${suffix}`, isActive: true } });
  await testPrisma.product.create({ data: {
    id: productId, name: "قميص اختبار الدفع", slug: `store-checkout-product-${suffix}`, categoryId,
    basePrice: "350.00", isActive: true, isPublished: true,
  } });
  await testPrisma.productVariant.create({ data: {
    id: variantId, productId, sku: `WEB-CHK-${suffix.slice(0, 8).toUpperCase()}`,
    combinationKey: `store-checkout-${suffix}`, priceOverride: "399.50", isActive: true,
  } });
  const balance = await testPrisma.inventoryBalance.create({ data: {
    warehouseId: warehouse.id, variantId, onHand: "5.000", reserved: "1.000", minimumQuantity: "0.000",
  } });
  createdBalances.add(balance.id);
  return { productId, variantId, warehouseId: warehouse.id };
}

async function createShippingOption() {
  const id = `store-checkout-shipping-${randomUUID()}`;
  createdShippingOptions.add(id);
  return testPrisma.storefrontShippingOption.create({ data: {
    id, name: "شحن اختبار القاهرة", description: "توصيل تجريبي", fee: "35.00",
    coveredGovernorates: ["القاهرة"], isActive: true,
  } });
}

function guestInput(variantId: string, shippingOptionId: string): StorefrontCheckoutInput {
  return {
    idempotencyKey: randomUUID(),
    items: [{ variantId, quantity: 2, expectedUnitPrice: "399.50" }],
    addressId: null,
    customerName: "عميل اختبار الدفع",
    phone: "01012345678",
    email: "checkout@example.test",
    governorate: "القاهرة",
    city: "مدينة نصر",
    district: "الحي السابع",
    streetAddress: "شارع اختبار الطلب 10",
    buildingNumber: "8",
    floor: "3",
    apartment: "7",
    landmark: "بجوار العلامة",
    deliveryNotes: "اتصل قبل الوصول",
    shippingOptionId,
    expectedShippingFee: "35.00",
    paymentOptionCode: "CASH_ON_DELIVERY",
  };
}

async function createUser() {
  const suffix = randomUUID();
  const id = `store-checkout-user-${suffix}`;
  createdUsers.add(id);
  await testPrisma.user.create({ data: {
    id, name: "عميل حساب الدفع", email: `store-checkout-${suffix}@example.test`, emailVerified: false,
    createdAt: new Date(), updatedAt: new Date(),
  } });
  return id;
}

describe("storefront checkout and stock reservation", () => {
  afterEach(async () => {
    for (const orderId of createdOrders) await testPrisma.storefrontOrder.deleteMany({ where: { id: orderId } });
    for (const userId of createdUsers) await testPrisma.user.deleteMany({ where: { id: userId } });
    for (const shippingOptionId of createdShippingOptions) await testPrisma.storefrontShippingOption.deleteMany({ where: { id: shippingOptionId } });
    for (const balanceId of createdBalances) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
    for (const variantId of createdVariants) await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
    for (const productId of createdProducts) await testPrisma.product.deleteMany({ where: { id: productId } });
    for (const categoryId of createdCategories) await testPrisma.category.deleteMany({ where: { id: categoryId } });
    createdOrders.clear(); createdUsers.clear(); createdShippingOptions.clear(); createdBalances.clear();
    createdVariants.clear(); createdProducts.clear(); createdCategories.clear();
  });

  it("creates an idempotent guest COD order and reserves stock without consuming it or posting accounting", async () => {
    const fixture = await createProductFixture();
    const shipping = await createShippingOption();
    const paymentOption = await testPrisma.storefrontPaymentOption.findUniqueOrThrow({ where: { code: "CASH_ON_DELIVERY" } });
    expect(paymentOption.isActive).toBe(true);

    const before = {
      posSales: await testPrisma.posSale.count(),
      cashMovements: await testPrisma.cashMovement.count(),
      journalEntries: await testPrisma.journalEntry.count(),
    };
    const input = guestInput(fixture.variantId, shipping.id);
    const order = await placeStorefrontOrder(input, null);
    createdOrders.add(order.id);

    expect(order).toMatchObject({
      number: expect.stringMatching(/^WEB-\d{8}$/),
      status: "RECEIVED",
      paymentStatus: "PENDING",
      subtotal: "799.00",
      discountTotal: "0.00",
      total: "834.00",
      shipping: { name: shipping.name, fee: "35.00" },
      payment: { code: "CASH_ON_DELIVERY", status: "PENDING" },
    });

    const retry = await placeStorefrontOrder(input, null);
    expect(retry.id).toBe(order.id);
    expect(retry.confirmationToken).toBe(order.confirmationToken);
    await expect(placeStorefrontOrder({ ...input, customerName: "طلب مختلف" }, null))
      .rejects.toMatchObject({ code: "CHECKOUT_IDEMPOTENCY_CONFLICT", statusCode: 409 });
    const confirmation = await getStorefrontOrderConfirmation(order.confirmationToken);
    expect(confirmation?.items).toHaveLength(1);
    expect(confirmation?.items[0]).toMatchObject({ productName: "قميص اختبار الدفع", quantity: 2, unitPrice: "399.50", total: "799.00" });

    const balance = await testPrisma.inventoryBalance.findFirstOrThrow({ where: { variantId: fixture.variantId } });
    expect(balance.onHand.toFixed(3)).toBe("5.000");
    expect(balance.reserved.toFixed(3)).toBe("3.000");
    const reservations = await testPrisma.storefrontStockReservation.findMany({ where: { orderItem: { orderId: order.id } } });
    expect(reservations).toHaveLength(1);
    expect(reservations[0].status).toBe("ACTIVE");
    expect(reservations[0].quantity.toFixed(3)).toBe("2.000");

    expect(await testPrisma.posSale.count()).toBe(before.posSales);
    expect(await testPrisma.cashMovement.count()).toBe(before.cashMovements);
    expect(await testPrisma.journalEntry.count()).toBe(before.journalEntries);
    await expect(placeStorefrontOrder({
      ...input, idempotencyKey: randomUUID(), items: [{ ...input.items[0], expectedUnitPrice: "410.00" }],
    }, null)).rejects.toMatchObject({ code: "CHECKOUT_PRICE_CHANGED", statusCode: 409 });
    await expect(placeStorefrontOrder({ ...input, expectedShippingFee: "36.00", idempotencyKey: randomUUID() }, null))
      .rejects.toMatchObject({ code: "CHECKOUT_SHIPPING_FEE_CHANGED", statusCode: 409 });
    await expect(placeStorefrontOrder({ ...input, governorate: "الإسكندرية", idempotencyKey: randomUUID() }, null))
      .rejects.toMatchObject({ code: "CHECKOUT_SHIPPING_GOVERNORATE_UNSUPPORTED", statusCode: 409 });
    const unchanged = await testPrisma.inventoryBalance.findFirstOrThrow({ where: { variantId: fixture.variantId } });
    expect(unchanged.onHand.toFixed(3)).toBe("5.000");
    expect(unchanged.reserved.toFixed(3)).toBe("3.000");
  });

  it("uses an account-owned saved address, requires an exact saved cart, and clears it only after order creation", async () => {
    const fixture = await createProductFixture();
    const shipping = await createShippingOption();
    const userId = await createUser();
    const address = await testPrisma.customerAddress.create({ data: {
      userId, label: "المنزل", recipientName: "مستخدم العنوان المحفوظ", phone: "01012345678",
      governorate: "القاهرة", city: "مدينة نصر", district: null, streetAddress: "شارع محفوظ 5",
      buildingNumber: "12", floor: null, apartment: null, landmark: null, deliveryNotes: null, isDefault: true,
    } });
    const cart = await testPrisma.customerCart.create({ data: { userId } });
    await testPrisma.customerCartItem.create({ data: { cartId: cart.id, variantId: fixture.variantId, quantity: 2 } });

    const input = {
      ...guestInput(fixture.variantId, shipping.id),
      addressId: address.id,
      customerName: "",
      phone: "",
      email: null,
      governorate: "",
      city: "",
      streetAddress: "",
    };
    const order = await placeStorefrontOrder(input, userId);
    createdOrders.add(order.id);

    const saved = await testPrisma.storefrontOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved).toMatchObject({
      userId,
      customerName: "مستخدم العنوان المحفوظ",
      phone: "01012345678",
      governorate: "القاهرة",
      city: "مدينة نصر",
      streetAddress: "شارع محفوظ 5",
      buildingNumber: "12",
    });
    expect(await testPrisma.customerCartItem.count({ where: { cart: { userId } } })).toBe(0);
    const balance = await testPrisma.inventoryBalance.findFirstOrThrow({ where: { variantId: fixture.variantId } });
    expect(balance.onHand.toFixed(3)).toBe("5.000");
    expect(balance.reserved.toFixed(3)).toBe("3.000");

    await expect(placeStorefrontOrder({ ...input, items: [{ ...input.items[0], quantity: 1 }], idempotencyKey: randomUUID() }, userId))
      .rejects.toMatchObject({ code: "CHECKOUT_CART_CHANGED", statusCode: 409 });
  });
});

afterAll(async () => {
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
