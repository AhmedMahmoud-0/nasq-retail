import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { testPrisma } from "../helpers/auth.test-config";
import { getPrismaClient } from "../../src/server/db/prisma";
import { placeStorefrontOrder } from "../../src/modules/storefront/checkout";
import {
  getAdminStorefrontOrder,
  getCustomerStorefrontOrder,
  listCustomerStorefrontOrders,
  trackGuestStorefrontOrder,
  updateAdminStorefrontOrderStatus,
} from "../../src/modules/storefront/order-management";
import type { StorefrontCheckoutInput } from "../../src/modules/storefront/checkout-validation";

const createdOrders = new Set<string>();
const createdOrderNumbers = new Set<string>();
const createdUsers = new Set<string>();
const createdShippingOptions = new Set<string>();
const createdBalances = new Set<string>();
const createdWarehouses = new Set<string>();
const createdVariants = new Set<string>();
const createdProducts = new Set<string>();
const createdCategories = new Set<string>();

async function createBaseFixture(options: { splitAcrossWarehouses?: boolean } = {}) {
  const suffix = randomUUID();
  const categoryId = `order-management-category-${suffix}`;
  const productId = `order-management-product-${suffix}`;
  const variantId = `order-management-variant-${suffix}`;
  createdCategories.add(categoryId);
  createdProducts.add(productId);
  createdVariants.add(variantId);

  const primaryWarehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true, branchId: true },
  });
  await testPrisma.category.create({ data: {
    id: categoryId,
    name: "تصنيف اختبار إدارة الطلبات",
    slug: `order-management-category-${suffix}`,
    isActive: true,
  } });
  await testPrisma.product.create({ data: {
    id: productId,
    name: `قميص إدارة الطلبات ${suffix.slice(0, 6)}`,
    slug: `order-management-product-${suffix}`,
    categoryId,
    basePrice: "350.00",
    isActive: true,
    isPublished: true,
  } });
  await testPrisma.productVariant.create({ data: {
    id: variantId,
    productId,
    sku: `WEB-ORD-${suffix.slice(0, 8).toUpperCase()}`,
    combinationKey: `order-management-${suffix}`,
    priceOverride: "399.50",
    isActive: true,
  } });

  const warehouseIds = [primaryWarehouse.id];
  const balances = options.splitAcrossWarehouses
    ? [{ warehouseId: primaryWarehouse.id, onHand: "1.000", reserved: "0.000" }]
    : [{ warehouseId: primaryWarehouse.id, onHand: "5.000", reserved: "1.000" }];

  if (options.splitAcrossWarehouses) {
    const warehouseId = `order-management-warehouse-${suffix}`;
    createdWarehouses.add(warehouseId);
    await testPrisma.warehouse.create({ data: {
      id: warehouseId,
      branchId: primaryWarehouse.branchId,
      code: `WEB-ORD-${suffix.slice(0, 10).toUpperCase()}`,
      name: `مخزن اختبار الطلبات ${suffix.slice(0, 6)}`,
      isPrimary: false,
      isActive: true,
    } });
    warehouseIds.push(warehouseId);
    balances.push({ warehouseId, onHand: "1.000", reserved: "0.000" });
  }

  for (const balanceInput of balances) {
    const balance = await testPrisma.inventoryBalance.create({ data: {
      warehouseId: balanceInput.warehouseId,
      variantId,
      onHand: balanceInput.onHand,
      reserved: balanceInput.reserved,
      minimumQuantity: "0.000",
      movingAverageUnitCost: "150.0000",
    } });
    createdBalances.add(balance.id);
  }

  const shippingId = `order-management-shipping-${suffix}`;
  createdShippingOptions.add(shippingId);
  await testPrisma.storefrontShippingOption.create({ data: {
    id: shippingId,
    name: "شحن اختبار إدارة الطلبات",
    fee: "35.00",
    coveredGovernorates: ["القاهرة"],
    isActive: true,
  } });

  const input: StorefrontCheckoutInput = {
    idempotencyKey: randomUUID(),
    items: [{ variantId, quantity: 2, expectedUnitPrice: "399.50" }],
    addressId: null,
    customerName: "عميل اختبار إدارة الطلبات",
    phone: "01012345678",
    email: "order-management@example.test",
    governorate: "القاهرة",
    city: "مدينة نصر",
    district: "الحي السابع",
    streetAddress: "شارع اختبار إدارة الطلبات 10",
    buildingNumber: "8",
    floor: "3",
    apartment: "7",
    landmark: "بجوار العلامة",
    deliveryNotes: "اتصل قبل الوصول",
    shippingOptionId: shippingId,
    expectedShippingFee: "35.00",
    paymentOptionCode: "CASH_ON_DELIVERY",
  };
  const order = await placeStorefrontOrder(input, null);
  createdOrders.add(order.id);
  createdOrderNumbers.add(order.number);
  return { order, variantId, warehouseIds };
}

async function createActor(name = "مدير اختبار الطلبات") {
  const id = `order-management-actor-${randomUUID()}`;
  createdUsers.add(id);
  await testPrisma.user.create({ data: {
    id,
    name,
    email: `${id}@example.test`,
    emailVerified: false,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  } });
  return { id, name };
}

describe("storefront order management", () => {
  afterEach(async () => {
    try {
      const hasLedgerMovements = createdOrderNumbers.size > 0
        && (await testPrisma.stockMovement.count({ where: { reference: { in: [...createdOrderNumbers] } } })) > 0;

      if (hasLedgerMovements) {
        // StockMovement is append-only and has RESTRICT references to its warehouse,
        // variant, and actor. Keep this delivered-order fixture intact as ledger history.
        return;
      }

      for (const orderId of createdOrders) await testPrisma.storefrontOrder.deleteMany({ where: { id: orderId } });
      for (const userId of createdUsers) await testPrisma.user.deleteMany({ where: { id: userId } });
      for (const shippingId of createdShippingOptions) await testPrisma.storefrontShippingOption.deleteMany({ where: { id: shippingId } });
      for (const balanceId of createdBalances) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
      for (const warehouseId of createdWarehouses) await testPrisma.warehouse.deleteMany({ where: { id: warehouseId } });
      for (const variantId of createdVariants) await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
      for (const productId of createdProducts) await testPrisma.product.deleteMany({ where: { id: productId } });
      for (const categoryId of createdCategories) await testPrisma.category.deleteMany({ where: { id: categoryId } });
    } finally {
      createdOrders.clear(); createdOrderNumbers.clear(); createdUsers.clear(); createdShippingOptions.clear();
      createdBalances.clear(); createdWarehouses.clear(); createdVariants.clear(); createdProducts.clear(); createdCategories.clear();
    }
  });

  it("tracks guest orders using the order number and matching phone only", async () => {
    const { order } = await createBaseFixture();
    const result = await trackGuestStorefrontOrder(order.number, "+20 10 1234 5678");
    expect(result).toMatchObject({ number: order.number, status: "RECEIVED", phoneLastFour: "5678" });
    expect(result.timeline).toHaveLength(1);
    expect(result.timeline[0]).toMatchObject({ status: "RECEIVED", publicNote: "تم استلام طلبك بنجاح." });
    await expect(trackGuestStorefrontOrder(order.number, "01099999999"))
      .rejects.toMatchObject({ code: "ORDER_TRACKING_NOT_FOUND", statusCode: 404 });
  });

  it("releases reservations when an order is cancelled and records each allowed transition", async () => {
    const { order, variantId } = await createBaseFixture();
    const actor = await createActor();

    const first = await updateAdminStorefrontOrderStatus(order.id, { status: "UNDER_REVIEW", publicNote: "تمت مراجعة الطلب." }, actor.id);
    expect(first.status).toBe("UNDER_REVIEW");
    const cancelled = await updateAdminStorefrontOrderStatus(order.id, { status: "CANCELLED", publicNote: "تعذر تأكيد الطلب." }, actor.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.timeline.map((event) => event.status)).toEqual(["RECEIVED", "UNDER_REVIEW", "CANCELLED"]);

    const balance = await testPrisma.inventoryBalance.findFirstOrThrow({ where: { variantId } });
    expect(balance.onHand.toFixed(3)).toBe("5.000");
    expect(balance.reserved.toFixed(3)).toBe("1.000");
    const reservation = await testPrisma.storefrontStockReservation.findMany({ where: { orderItem: { orderId: order.id } } });
    expect(reservation.map((item) => item.status)).toEqual(["RELEASED"]);

    const retry = await updateAdminStorefrontOrderStatus(order.id, { status: "CANCELLED", publicNote: null }, actor.id);
    expect(retry.unchanged).toBe(true);
    expect(await testPrisma.storefrontOrderStatusHistory.count({ where: { orderId: order.id } })).toBe(3);
  });

  it("prevents invalid transitions and consumes split warehouse reservations exactly once on delivery", async () => {
    const { order, variantId, warehouseIds } = await createBaseFixture({ splitAcrossWarehouses: true });
    const actor = await createActor();

    await expect(updateAdminStorefrontOrderStatus(order.id, { status: "SHIPPED", publicNote: null }, actor.id))
      .rejects.toMatchObject({ code: "ORDER_STATUS_TRANSITION_NOT_ALLOWED", statusCode: 409 });
    expect((await getAdminStorefrontOrder(order.id))?.status).toBe("RECEIVED");

    for (const status of ["UNDER_REVIEW", "PREPARING", "SHIPPED"] as const) {
      await updateAdminStorefrontOrderStatus(order.id, { status, publicNote: null }, actor.id);
    }
    const delivered = await updateAdminStorefrontOrderStatus(order.id, { status: "DELIVERED", publicNote: "تم التسليم بنجاح." }, actor.id);
    expect(delivered.status).toBe("DELIVERED");
    expect(delivered.paymentStatus).toBe("PENDING");
    expect(delivered.timeline.map((event) => event.status)).toEqual(["RECEIVED", "UNDER_REVIEW", "PREPARING", "SHIPPED", "DELIVERED"]);

    const balances = await testPrisma.inventoryBalance.findMany({ where: { warehouseId: { in: warehouseIds }, variantId } });
    expect(balances).toHaveLength(2);
    expect(balances.reduce((sum, balance) => sum + balance.onHand.toNumber(), 0)).toBe(0);
    expect(balances.reduce((sum, balance) => sum + balance.reserved.toNumber(), 0)).toBe(0);
    const reservations = await testPrisma.storefrontStockReservation.findMany({ where: { orderItem: { orderId: order.id } } });
    expect(reservations).toHaveLength(2);
    expect(reservations.every((reservation) => reservation.status === "CONSUMED")).toBe(true);

    const movements = await testPrisma.stockMovement.findMany({ where: { reference: order.number }, orderBy: { warehouseId: "asc" } });
    expect(movements).toHaveLength(2);
    expect(movements.every((movement) => movement.type === "ISSUE" && movement.direction === "OUT")).toBe(true);
    expect(movements.reduce((sum, movement) => sum + movement.quantity.toNumber(), 0)).toBe(2);

    const retry = await updateAdminStorefrontOrderStatus(order.id, { status: "DELIVERED", publicNote: null }, actor.id);
    expect(retry.unchanged).toBe(true);
    expect(await testPrisma.stockMovement.count({ where: { reference: order.number } })).toBe(2);
    expect(await testPrisma.storefrontOrderStatusHistory.count({ where: { orderId: order.id } })).toBe(5);
  });

  it("keeps customer order reads scoped to the authenticated account", async () => {
    const { order } = await createBaseFixture();
    const customerOne = `order-customer-one-${randomUUID()}`;
    const customerTwo = `order-customer-two-${randomUUID()}`;
    createdUsers.add(customerOne);
    createdUsers.add(customerTwo);
    await testPrisma.user.createMany({ data: [
      { id: customerOne, name: "العميل الأول", email: `${customerOne}@example.test`, emailVerified: false, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      { id: customerTwo, name: "العميل الثاني", email: `${customerTwo}@example.test`, emailVerified: false, isActive: true, createdAt: new Date(), updatedAt: new Date() },
    ] });
    await testPrisma.storefrontOrder.update({ where: { id: order.id }, data: { userId: customerOne } });

    const ownOrders = await listCustomerStorefrontOrders(customerOne, 1, 10);
    expect(ownOrders.orders.map((item) => item.id)).toContain(order.id);
    await expect(getCustomerStorefrontOrder(customerTwo, order.id)).resolves.toBeNull();
    expect((await getCustomerStorefrontOrder(customerOne, order.id))?.id).toBe(order.id);
  });
});

afterAll(async () => {
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
