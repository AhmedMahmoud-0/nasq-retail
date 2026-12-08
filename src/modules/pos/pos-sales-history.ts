import "server-only";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { PosSalesHistoryQuery } from "./pos-sales-history-validation";

const SALE_LIST_INCLUDE = {
  cashierSession: { select: { number: true } },
  cashMovement: {
    select: {
      amount: true,
      reference: true,
      financeCashAccount: { select: { name: true, type: true } },
      paymentMethod: { select: { id: true, code: true, name: true } },
    },
  },
  _count: { select: { items: true } },
} satisfies Prisma.PosSaleInclude;

type SaleListRecord = Prisma.PosSaleGetPayload<{ include: typeof SALE_LIST_INCLUDE }>;

const SALE_DETAILS_INCLUDE = {
  cashier: { select: { id: true, name: true } },
  cashierSession: { select: { id: true, number: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: { orderBy: { createdAt: "asc" } },
  cashMovement: {
    select: {
      id: true,
      number: true,
      amount: true,
      reference: true,
      occurredAt: true,
      financeCashAccount: { select: { id: true, name: true, type: true } },
      paymentMethod: { select: { id: true, code: true, name: true } },
    },
  },
} satisfies Prisma.PosSaleInclude;

type SaleDetailsRecord = Prisma.PosSaleGetPayload<{ include: typeof SALE_DETAILS_INCLUDE }>;

function fixed(value: Prisma.Decimal | null | undefined, digits = 2): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(digits);
}

function buildWhere(
  query: PosSalesHistoryQuery,
  actorUserId: string,
  canViewAllCashiers: boolean,
): Prisma.PosSaleWhereInput {
  const where: Prisma.PosSaleWhereInput = { status: "COMPLETED" };

  if (!canViewAllCashiers) where.cashierUserId = actorUserId;
  else if (query.cashierUserId) where.cashierUserId = query.cashierUserId;

  if (query.from || query.to) {
    where.soldAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }
  if (query.paymentMethodId) {
    where.cashMovement = { is: { paymentMethodId: query.paymentMethodId } };
  }
  if (query.search) {
    where.OR = [
      { number: { contains: query.search, mode: "insensitive" } },
      { cashierName: { contains: query.search, mode: "insensitive" } },
      { cashierSession: { is: { number: { contains: query.search, mode: "insensitive" } } } },
      { items: { some: { productName: { contains: query.search, mode: "insensitive" } } } },
      { items: { some: { sku: { contains: query.search, mode: "insensitive" } } } },
    ];
  }

  return where;
}

function saleListDto(sale: SaleListRecord) {
  const payment = sale.cashMovement;
  return {
    id: sale.id,
    number: sale.number,
    status: sale.status,
    soldAt: sale.soldAt.toISOString(),
    cashierName: sale.cashierName,
    cashierSessionNumber: sale.cashierSession?.number ?? null,
    currencyCode: sale.currencyCode,
    subtotal: fixed(sale.subtotal),
    discountTotal: fixed(sale.discountTotal),
    total: fixed(sale.total),
    itemCount: sale._count.items,
    payment: payment ? {
      amount: fixed(payment.amount),
      reference: payment.reference,
      cashAccountName: payment.financeCashAccount.name,
      cashAccountType: payment.financeCashAccount.type,
      paymentMethodId: payment.paymentMethod.id,
      paymentMethodCode: payment.paymentMethod.code,
      paymentMethodName: payment.paymentMethod.name,
    } : null,
  };
}

function saleDetailsDto(sale: SaleDetailsRecord, storeName: string) {
  const payment = sale.cashMovement;
  return {
    id: sale.id,
    storeName,
    number: sale.number,
    status: sale.status,
    soldAt: sale.soldAt.toISOString(),
    cashier: sale.cashier ?? { id: sale.cashierUserId, name: sale.cashierName },
    cashierName: sale.cashierName,
    cashierSession: sale.cashierSession,
    warehouse: sale.warehouse,
    currencyCode: sale.currencyCode,
    subtotal: fixed(sale.subtotal),
    discountTotal: fixed(sale.discountTotal),
    total: fixed(sale.total),
    items: sale.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      sku: item.sku,
      quantity: fixed(item.quantity, 3),
      unitPrice: fixed(item.unitPrice),
      discountPercent: fixed(item.discountPercent),
      subtotal: fixed(item.subtotal),
      discountAmount: fixed(item.discountAmount),
      total: fixed(item.total),
    })),
    payment: payment ? {
      id: payment.id,
      number: payment.number,
      amount: fixed(payment.amount),
      reference: payment.reference,
      occurredAt: payment.occurredAt.toISOString(),
      cashAccount: payment.financeCashAccount,
      paymentMethod: payment.paymentMethod,
    } : null,
  };
}

export async function listPosSalesHistory(
  query: PosSalesHistoryQuery,
  actorUserId: string,
  canViewAllCashiers: boolean,
) {
  return getPrismaClient().$transaction((tx) =>
    listPosSalesHistoryTx(tx, query, actorUserId, canViewAllCashiers),
    { isolationLevel: "RepeatableRead", timeout: 15_000 },
  );
}

export async function listPosSalesHistoryTx(
  tx: Prisma.TransactionClient,
  query: PosSalesHistoryQuery,
  actorUserId: string,
  canViewAllCashiers: boolean,
) {
  const where = buildWhere(query, actorUserId, canViewAllCashiers);
  const skip = (query.page - 1) * query.pageSize;
  const [sales, totalItems, aggregate, paymentMethods, cashiers, settings] = await Promise.all([
    tx.posSale.findMany({
      where,
      include: SALE_LIST_INCLUDE,
      orderBy: [{ soldAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: query.pageSize,
    }),
    tx.posSale.count({ where }),
    tx.posSale.aggregate({
      where,
      _sum: { subtotal: true, discountTotal: true, total: true },
    }),
    tx.financePaymentMethod.findMany({
      where: { movements: { some: { posSaleId: { not: null } } } },
      select: { id: true, name: true, code: true },
      orderBy: [{ name: "asc" }],
    }),
    canViewAllCashiers
      ? tx.user.findMany({
          where: { posSales: { some: { status: "COMPLETED" } } },
          select: { id: true, name: true },
          orderBy: [{ name: "asc" }],
        })
      : Promise.resolve([]),
    tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / query.pageSize));
  return {
    sales: sales.map(saleListDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages,
      hasPreviousPage: query.page > 1,
      hasNextPage: query.page < totalPages,
    },
    summary: {
      salesCount: totalItems,
      subtotal: fixed(aggregate._sum.subtotal),
      discounts: fixed(aggregate._sum.discountTotal),
      total: fixed(aggregate._sum.total),
      currencyCode: settings?.currencyCode ?? sales[0]?.currencyCode ?? "EGP",
    },
    filters: {
      paymentMethods,
      cashiers,
    },
  };
}

export async function getPosSaleDetails(
  saleId: string,
  actorUserId: string,
  canViewAllCashiers: boolean,
) {
  const client = getPrismaClient();
  const [sale, settings] = await Promise.all([
    client.posSale.findFirst({
      where: {
        id: saleId,
        status: "COMPLETED",
        ...(canViewAllCashiers ? {} : { cashierUserId: actorUserId }),
      },
      include: SALE_DETAILS_INCLUDE,
    }),
    client.storeSettings.findUnique({ where: { id: "default" }, select: { storeName: true } }),
  ]);

  if (!sale) {
    throw new AppError("عملية البيع غير موجودة أو لا تملك صلاحية عرضها.", {
      code: "POS_SALE_NOT_FOUND",
      statusCode: 404,
      exposeMessage: true,
    });
  }

  return { sale: saleDetailsDto(sale, settings?.storeName ?? "نَسَق") };
}

export async function getPosSaleDetailsTx(
  tx: Prisma.TransactionClient,
  saleId: string,
  actorUserId: string,
  canViewAllCashiers: boolean,
) {
  const [sale, settings] = await Promise.all([
    tx.posSale.findFirst({
      where: {
        id: saleId,
        status: "COMPLETED",
        ...(canViewAllCashiers ? {} : { cashierUserId: actorUserId }),
      },
      include: SALE_DETAILS_INCLUDE,
    }),
    tx.storeSettings.findUnique({ where: { id: "default" }, select: { storeName: true } }),
  ]);
  if (!sale) return null;
  return { sale: saleDetailsDto(sale, settings?.storeName ?? "نَسَق") };
}
