import "server-only";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import {
  STOREFRONT_ORDER_STATUSES,
  type StorefrontOrderListQuery,
  type StorefrontOrderStatus,
  type UpdateStorefrontOrderStatusInput,
} from "./order-management-validation";

function orderError(message: string, code: string, statusCode = 409): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function money(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(2);
}

const ALLOWED_TRANSITIONS: Record<StorefrontOrderStatus, readonly StorefrontOrderStatus[]> = {
  RECEIVED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "DELIVERY_FAILED"],
  DELIVERY_FAILED: ["PREPARING", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function getAllowedStorefrontOrderTransitions(status: StorefrontOrderStatus) {
  return [...ALLOWED_TRANSITIONS[status]];
}

const ORDER_DETAIL_SELECT = {
  id: true,
  number: true,
  userId: true,
  status: true,
  paymentStatus: true,
  customerName: true,
  phone: true,
  email: true,
  governorate: true,
  city: true,
  district: true,
  streetAddress: true,
  buildingNumber: true,
  floor: true,
  apartment: true,
  landmark: true,
  deliveryNotes: true,
  shippingOptionName: true,
  shippingFee: true,
  paymentOptionCode: true,
  paymentOptionName: true,
  currencyCode: true,
  subtotal: true,
  discountTotal: true,
  total: true,
  createdAt: true,
  updatedAt: true,
  items: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
    select: {
      id: true,
      variantId: true,
      productName: true,
      productSlug: true,
      sku: true,
      attributes: true,
      quantity: true,
      unitPrice: true,
      discountAmount: true,
      total: true,
    },
  },
  statusHistory: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      publicNote: true,
      actorName: true,
      createdAt: true,
    },
  },
} satisfies Prisma.StorefrontOrderSelect;

type OrderDetailRecord = Prisma.StorefrontOrderGetPayload<{ select: typeof ORDER_DETAIL_SELECT }>;

function mapOrderDetail(order: OrderDetailRecord) {
  return {
    id: order.id,
    number: order.number,
    userId: order.userId,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customer: {
      name: order.customerName,
      phone: order.phone,
      email: order.email,
    },
    address: {
      governorate: order.governorate,
      city: order.city,
      district: order.district,
      streetAddress: order.streetAddress,
      buildingNumber: order.buildingNumber,
      floor: order.floor,
      apartment: order.apartment,
      landmark: order.landmark,
      deliveryNotes: order.deliveryNotes,
    },
    shipping: { name: order.shippingOptionName, fee: money(order.shippingFee) },
    payment: { code: order.paymentOptionCode, name: order.paymentOptionName, status: order.paymentStatus },
    currencyCode: order.currencyCode,
    subtotal: money(order.subtotal),
    discountTotal: money(order.discountTotal),
    total: money(order.total),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      productName: item.productName,
      productSlug: item.productSlug,
      sku: item.sku,
      attributes: item.attributes,
      quantity: item.quantity,
      unitPrice: money(item.unitPrice),
      discountAmount: money(item.discountAmount),
      total: money(item.total),
    })),
    timeline: order.statusHistory.map((event) => ({
      id: event.id,
      fromStatus: event.fromStatus,
      status: event.toStatus,
      publicNote: event.publicNote,
      actorName: event.actorName,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

function buildWhere(query: StorefrontOrderListQuery, userId?: string): Prisma.StorefrontOrderWhereInput {
  const AND: Prisma.StorefrontOrderWhereInput[] = [];
  if (userId) AND.push({ userId });
  if (query.status) AND.push({ status: query.status });
  if (query.paymentStatus) AND.push({ paymentStatus: query.paymentStatus });
  if (query.from || query.to) {
    AND.push({ createdAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } });
  }
  if (query.q) {
    AND.push({
      OR: [
        { number: { contains: query.q, mode: "insensitive" } },
        { customerName: { contains: query.q, mode: "insensitive" } },
        { phone: { contains: query.q, mode: "insensitive" } },
        { email: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }
  return AND.length ? { AND } : {};
}

const ORDER_LIST_SELECT = {
  id: true,
  number: true,
  status: true,
  paymentStatus: true,
  customerName: true,
  phone: true,
  governorate: true,
  city: true,
  shippingOptionName: true,
  currencyCode: true,
  total: true,
  createdAt: true,
  _count: { select: { items: true } },
} satisfies Prisma.StorefrontOrderSelect;

type OrderListRecord = Prisma.StorefrontOrderGetPayload<{ select: typeof ORDER_LIST_SELECT }>;

function mapOrderListItem(order: OrderListRecord) {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerName: order.customerName,
    phone: order.phone,
    governorate: order.governorate,
    city: order.city,
    shippingOptionName: order.shippingOptionName,
    currencyCode: order.currencyCode,
    total: money(order.total),
    createdAt: order.createdAt.toISOString(),
    lineCount: order._count.items,
  };
}

export async function listAdminStorefrontOrders(query: StorefrontOrderListQuery) {
  const prisma = getPrismaClient();
  const where = buildWhere(query);
  const [total, orders, grouped] = await Promise.all([
    prisma.storefrontOrder.count({ where }),
    prisma.storefrontOrder.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: ORDER_LIST_SELECT,
    }),
    prisma.storefrontOrder.groupBy({ by: ["status"], where, _count: { _all: true } }),
  ]);
  const statusCounts = Object.fromEntries(STOREFRONT_ORDER_STATUSES.map((status) => [status, 0])) as Record<StorefrontOrderStatus, number>;
  for (const item of grouped) statusCounts[item.status] = item._count._all;
  return {
    orders: orders.map(mapOrderListItem),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    statusCounts,
  };
}

export async function listCustomerStorefrontOrders(userId: string, page = 1, pageSize = 10) {
  const prisma = getPrismaClient();
  const where = { userId } satisfies Prisma.StorefrontOrderWhereInput;
  const [total, orders] = await Promise.all([
    prisma.storefrontOrder.count({ where }),
    prisma.storefrontOrder.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: ORDER_LIST_SELECT,
    }),
  ]);
  return {
    orders: orders.map(mapOrderListItem),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getAdminStorefrontOrder(orderId: string) {
  const order = await getPrismaClient().storefrontOrder.findUnique({ where: { id: orderId }, select: ORDER_DETAIL_SELECT });
  return order ? { ...mapOrderDetail(order), allowedNextStatuses: getAllowedStorefrontOrderTransitions(order.status) } : null;
}

export async function getCustomerStorefrontOrder(userId: string, orderId: string) {
  const order = await getPrismaClient().storefrontOrder.findFirst({ where: { id: orderId, userId }, select: ORDER_DETAIL_SELECT });
  return order ? mapOrderDetail(order) : null;
}

function normalizeEgyptianPhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0020")) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith("20") && digits.length === 12) digits = `0${digits.slice(2)}`;
  return digits;
}

export async function trackGuestStorefrontOrder(orderNumber: string, phone: string) {
  const order = await getPrismaClient().storefrontOrder.findUnique({ where: { number: orderNumber }, select: ORDER_DETAIL_SELECT });
  if (!order || order.userId !== null || normalizeEgyptianPhone(order.phone) !== normalizeEgyptianPhone(phone)) {
    orderError("تعذر العثور على طلب مطابق لرقم الطلب ورقم الهاتف. راجع البيانات وحاول مرة أخرى.", "ORDER_TRACKING_NOT_FOUND", 404);
  }
  const details = mapOrderDetail(order);
  return {
    number: details.number,
    status: details.status,
    paymentStatus: details.paymentStatus,
    customerName: details.customer.name,
    phoneLastFour: normalizeEgyptianPhone(details.customer.phone).slice(-4),
    address: details.address,
    shipping: details.shipping,
    payment: details.payment,
    currencyCode: details.currencyCode,
    subtotal: details.subtotal,
    discountTotal: details.discountTotal,
    total: details.total,
    createdAt: details.createdAt,
    items: details.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      sku: item.sku,
      attributes: item.attributes,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount,
      total: item.total,
    })),
    timeline: details.timeline,
  };
}

interface ActiveReservationRecord {
  id: string;
  orderItemId: string;
  inventoryBalanceId: string;
  quantity: Prisma.Decimal;
  inventoryBalance: {
    id: string;
    warehouseId: string;
    variantId: string;
    onHand: Prisma.Decimal;
    reserved: Prisma.Decimal;
    movingAverageUnitCost: Prisma.Decimal | null;
  };
  orderItem: {
    id: string;
    variantId: string | null;
    productName: string;
    sku: string;
    quantity: number;
  };
}

async function lockOrderInventoryBalances(tx: Prisma.TransactionClient, reservations: ActiveReservationRecord[]) {
  const balanceIds = [...new Set(reservations.map((reservation) => reservation.inventoryBalanceId))].sort();
  if (!balanceIds.length) return new Map<string, { id: string; warehouseId: string; variantId: string; onHand: Prisma.Decimal; reserved: Prisma.Decimal; movingAverageUnitCost: Prisma.Decimal | null }>();
  await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "InventoryBalance"
    WHERE "id" IN (${Prisma.join(balanceIds)})
    ORDER BY "id" ASC
    FOR UPDATE
  `);
  const balances = await tx.inventoryBalance.findMany({ where: { id: { in: balanceIds } }, orderBy: { id: "asc" } });
  return new Map(balances.map((balance) => [balance.id, balance]));
}

async function releaseOrderReservations(tx: Prisma.TransactionClient, reservations: ActiveReservationRecord[]) {
  const quantityByBalance = new Map<string, Prisma.Decimal>();
  for (const reservation of reservations) {
    quantityByBalance.set(
      reservation.inventoryBalanceId,
      (quantityByBalance.get(reservation.inventoryBalanceId) ?? new Prisma.Decimal(0)).add(reservation.quantity),
    );
  }

  const balances = await lockOrderInventoryBalances(tx, reservations);
  for (const [balanceId, quantity] of quantityByBalance) {
    const balance = balances.get(balanceId);
    if (!balance || balance.reserved.lessThan(quantity)) {
      orderError("تعذر تحرير حجز المخزون بسبب اختلاف الرصيد. أوقف تحديث الطلب وراجع المخزون.", "ORDER_RESERVATION_BALANCE_MISMATCH", 409);
    }
    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: { reserved: { decrement: quantity } },
    });
  }

  if (reservations.length) {
    await tx.storefrontStockReservation.updateMany({
      where: { id: { in: reservations.map((reservation) => reservation.id) }, status: "ACTIVE" },
      data: { status: "RELEASED" },
    });
  }
}

async function consumeOrderReservations(
  tx: Prisma.TransactionClient,
  order: { id: string; number: string },
  items: Array<{ id: string; quantity: number }>,
  reservations: ActiveReservationRecord[],
  actor: { id: string; name: string; email: string },
) {
  const reservedByOrderItem = new Map<string, Prisma.Decimal>();
  for (const reservation of reservations) {
    reservedByOrderItem.set(
      reservation.orderItemId,
      (reservedByOrderItem.get(reservation.orderItemId) ?? new Prisma.Decimal(0)).add(reservation.quantity),
    );
  }
  for (const item of items) {
    if (!(reservedByOrderItem.get(item.id) ?? new Prisma.Decimal(0)).equals(new Prisma.Decimal(item.quantity))) {
      orderError("لا يمكن تأكيد التسليم لأن حجوزات المخزون لا تطابق كميات الطلب. راجع المخزون قبل المتابعة.", "ORDER_RESERVATION_MISMATCH", 409);
    }
  }
  const reservationsByBalance = new Map<string, ActiveReservationRecord[]>();
  for (const reservation of reservations) {
    const group = reservationsByBalance.get(reservation.inventoryBalanceId) ?? [];
    group.push(reservation);
    reservationsByBalance.set(reservation.inventoryBalanceId, group);
  }

  const balances = await lockOrderInventoryBalances(tx, reservations);
  for (const [balanceId, group] of reservationsByBalance) {
    const balance = balances.get(balanceId);
    const quantity = group.reduce((sum, reservation) => sum.add(reservation.quantity), new Prisma.Decimal(0));
    if (!balance || balance.reserved.lessThan(quantity) || balance.onHand.lessThan(quantity)) {
      orderError("لا يمكن تسليم الطلب لأن الرصيد الفعلي أو المحجوز غير كافٍ. راجع المخزون.", "ORDER_STOCK_CONSUMPTION_CONFLICT", 409);
    }

    const before = balance.onHand;
    const after = before.sub(quantity);
    const reservedAfter = balance.reserved.sub(quantity);
    const unitCost = balance.movingAverageUnitCost;
    const totalCost = unitCost ? quantity.mul(unitCost).toDecimalPlaces(2) : null;
    const representativeItem = group[0].orderItem;

    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: {
        onHand: after,
        reserved: reservedAfter,
        movingAverageUnitCost: after.isZero() ? null : unitCost,
      },
    });
    const movement = await tx.stockMovement.create({
      data: {
        warehouseId: balance.warehouseId,
        variantId: balance.variantId,
        productName: representativeItem.productName,
        sku: representativeItem.sku,
        type: "ISSUE",
        direction: "OUT",
        quantity,
        balanceBefore: before,
        balanceAfter: after,
        unitCost,
        totalCost,
        reason: `تسليم طلب المتجر الإلكتروني ${order.number}`,
        reference: order.number,
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
      select: { id: true },
    });
    await tx.storefrontStockReservation.updateMany({
      where: { id: { in: group.map((reservation) => reservation.id) }, status: "ACTIVE" },
      data: { status: "CONSUMED" },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        action: "STOCK_MOVEMENT_CREATED",
        entityType: "STOCK_MOVEMENT",
        entityId: movement.id,
        summary: `صرف ${quantity.toFixed(3)} من ${representativeItem.sku} عند تسليم الطلب ${order.number}.`,
        afterData: {
          orderId: order.id,
          orderNumber: order.number,
          variantId: balance.variantId,
          warehouseId: balance.warehouseId,
          quantity: quantity.toFixed(3),
          balanceBefore: before.toFixed(3),
          balanceAfter: after.toFixed(3),
          unitCost: unitCost?.toFixed(4) ?? null,
          totalCost: totalCost?.toFixed(2) ?? null,
        },
      },
    });
  }
}

export async function updateAdminStorefrontOrderStatus(
  orderId: string,
  input: UpdateStorefrontOrderStatusInput,
  actorUserId: string,
) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "id" FROM "StorefrontOrder" WHERE "id" = ${orderId} FOR UPDATE
      `);
      if (!lockedOrder.length) orderError("الطلب المطلوب غير موجود.", "STOREFRONT_ORDER_NOT_FOUND", 404);

      const current = await tx.storefrontOrder.findUniqueOrThrow({
        where: { id: orderId },
        select: { id: true, number: true, status: true, items: { select: { id: true, quantity: true } } },
      });
      if (current.status === input.status) {
        const unchanged = await tx.storefrontOrder.findUniqueOrThrow({ where: { id: orderId }, select: ORDER_DETAIL_SELECT });
        return { ...mapOrderDetail(unchanged), allowedNextStatuses: getAllowedStorefrontOrderTransitions(unchanged.status), unchanged: true };
      }
      if (!ALLOWED_TRANSITIONS[current.status].includes(input.status)) {
        orderError("انتقال حالة الطلب غير مسموح. راجع الحالة الحالية واختر الإجراء التالي المتاح.", "ORDER_STATUS_TRANSITION_NOT_ALLOWED", 409);
      }

      const actor = await tx.user.findUnique({ where: { id: actorUserId, isActive: true }, select: { id: true, name: true, email: true } });
      if (!actor) orderError("المستخدم المنفذ غير موجود أو غير نشط.", "ORDER_STATUS_ACTOR_INVALID", 403);

      const activeReservations = await tx.storefrontStockReservation.findMany({
        where: { orderItem: { orderId }, status: "ACTIVE" },
        orderBy: [{ inventoryBalanceId: "asc" }, { id: "asc" }],
        select: {
          id: true,
          orderItemId: true,
          inventoryBalanceId: true,
          quantity: true,
          inventoryBalance: {
            select: { id: true, warehouseId: true, variantId: true, onHand: true, reserved: true, movingAverageUnitCost: true },
          },
          orderItem: { select: { id: true, variantId: true, productName: true, sku: true, quantity: true } },
        },
      }) as ActiveReservationRecord[];

      if (input.status === "CANCELLED") {
        await releaseOrderReservations(tx, activeReservations);
      } else if (input.status === "DELIVERED") {
        await consumeOrderReservations(tx, current, current.items, activeReservations, actor);
      }

      const updated = await tx.storefrontOrder.update({ where: { id: orderId }, data: { status: input.status }, select: { id: true } });
      await tx.storefrontOrderStatusHistory.create({
        data: {
          orderId: updated.id,
          fromStatus: current.status,
          toStatus: input.status,
          publicNote: input.publicNote,
          actorUserId: actor.id,
          actorName: actor.name,
          actorEmail: actor.email,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          actorName: actor.name,
          actorEmail: actor.email,
          action: "STOREFRONT_ORDER_STATUS_CHANGED",
          entityType: "STOREFRONT_ORDER",
          entityId: orderId,
          summary: `تحديث حالة الطلب ${current.number} من ${current.status} إلى ${input.status}.`,
          beforeData: { status: current.status },
          afterData: {
            status: input.status,
            publicNote: input.publicNote,
            activeReservationCount: activeReservations.length,
            stockEffect: input.status === "CANCELLED" ? "RELEASED" : input.status === "DELIVERED" ? "CONSUMED" : "UNCHANGED",
          },
        },
      });
      const saved = await tx.storefrontOrder.findUniqueOrThrow({ where: { id: orderId }, select: ORDER_DETAIL_SELECT });
      return { ...mapOrderDetail(saved), allowedNextStatuses: getAllowedStorefrontOrderTransitions(saved.status), unchanged: false };
    }, { isolationLevel: "Serializable", timeout: 25_000, maxWait: 10_000 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      orderError("تم تعديل الطلب أو المخزون بالتزامن. حدّث الصفحة وراجع الحالة الحالية قبل المحاولة مرة أخرى.", "ORDER_CONCURRENT_UPDATE", 409);
    }
    throw error;
  }
}
