import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { PosSessionCloseInput, PosSessionOpenInput } from "./pos-session-validation";

const SESSION_INCLUDE = {
  cashier: { select: { id: true, name: true } },
  closedBy: { select: { id: true, name: true } },
  cashAccount: { select: { id: true, name: true, type: true } },
} satisfies Prisma.PosCashierSessionInclude;

type SessionRecord = Prisma.PosCashierSessionGetPayload<{ include: typeof SESSION_INCLUDE }>;

type PaymentSummary = {
  paymentMethodId: string;
  code: string;
  name: string;
  amount: Prisma.Decimal;
  count: number;
};

function sessionError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function fixed(value: Prisma.Decimal | null | undefined): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(2);
}

async function nextSessionNumber(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ value: bigint }>>(Prisma.sql`
    SELECT nextval('"PosCashierSession_number_seq"') AS value
  `);
  const value = rows[0]?.value;
  if (value === undefined) sessionError("تعذر توليد رقم الوردية.", "POS_SESSION_NUMBER_UNAVAILABLE", 500);
  return `SHIFT-${String(value).padStart(8, "0")}`;
}

async function summarizeSession(tx: Prisma.TransactionClient, session: SessionRecord) {
  const sales = await tx.posSale.findMany({
    where: { cashierSessionId: session.id },
    select: {
      total: true,
      cashMovement: {
        select: {
          amount: true,
          direction: true,
          financeCashAccountId: true,
          paymentMethod: { select: { id: true, code: true, name: true } },
        },
      },
    },
    orderBy: { soldAt: "asc" },
  });

  let salesTotal = new Prisma.Decimal(0);
  let collectedTotal = new Prisma.Decimal(0);
  let expectedCash = session.openingFloat;
  const payments = new Map<string, PaymentSummary>();

  for (const sale of sales) {
    salesTotal = salesTotal.plus(sale.total);
    const movement = sale.cashMovement;
    if (!movement) continue;

    if (movement.direction === "RECEIPT") {
      collectedTotal = collectedTotal.plus(movement.amount);
      if (movement.financeCashAccountId === session.cashAccountId) {
        expectedCash = expectedCash.plus(movement.amount);
      }
    }

    const key = movement.paymentMethod.id;
    const current = payments.get(key) ?? {
      paymentMethodId: key,
      code: movement.paymentMethod.code,
      name: movement.paymentMethod.name,
      amount: new Prisma.Decimal(0),
      count: 0,
    };
    current.amount = current.amount.plus(movement.amount);
    current.count += 1;
    payments.set(key, current);
  }

  return {
    salesCount: sales.length,
    salesTotal,
    collectedTotal,
    expectedCash,
    payments: [...payments.values()]
      .sort((left, right) => left.name.localeCompare(right.name, "ar"))
      .map((item) => ({
        paymentMethodId: item.paymentMethodId,
        code: item.code,
        name: item.name,
        amount: fixed(item.amount),
        count: item.count,
      })),
  };
}

async function sessionDto(tx: Prisma.TransactionClient, session: SessionRecord) {
  const summary = await summarizeSession(tx, session);
  return {
    id: session.id,
    number: session.number,
    status: session.status,
    cashier: session.cashier,
    closedBy: session.closedBy,
    cashAccount: session.cashAccount,
    openingFloat: fixed(session.openingFloat),
    expectedCash: fixed(session.expectedCash ?? summary.expectedCash),
    countedCash: session.countedCash === null ? null : fixed(session.countedCash),
    cashDifference: session.cashDifference === null ? null : fixed(session.cashDifference),
    openingNotes: session.openingNotes,
    closingNotes: session.closingNotes,
    openedAt: session.openedAt.toISOString(),
    closedAt: session.closedAt?.toISOString() ?? null,
    salesCount: summary.salesCount,
    salesTotal: fixed(summary.salesTotal),
    collectedTotal: fixed(summary.collectedTotal),
    payments: summary.payments,
  };
}

export async function getPosCashierSessionData(actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const [session, cashAccounts, settings] = await Promise.all([
      tx.posCashierSession.findFirst({
        where: { cashierUserId: actorUserId, status: "OPEN" },
        include: SESSION_INCLUDE,
        orderBy: { openedAt: "desc" },
      }),
      tx.financeCashAccount.findMany({
        where: {
          isActive: true,
          type: "CASH",
          chartAccount: { isActive: true, isGroup: false, type: "ASSET", normalSide: "DEBIT" },
        },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        select: { id: true, name: true, isDefault: true },
      }),
      tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
    ]);

    return {
      session: session ? await sessionDto(tx, session) : null,
      cashAccounts,
      currencyCode: settings?.currencyCode ?? "EGP",
    };
  }, { isolationLevel: "RepeatableRead", timeout: 15_000 });
}

export async function openPosCashierSession(input: PosSessionOpenInput, actorUserId: string) {
  try {
    return await getPrismaClient().$transaction(
      (tx) => openPosCashierSessionTx(tx, input, actorUserId),
      { isolationLevel: "Serializable", timeout: 15_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      sessionError("لديك وردية مفتوحة بالفعل. أغلق الوردية الحالية قبل فتح وردية جديدة.", "POS_SESSION_ALREADY_OPEN", 409);
    }
    throw error;
  }
}

export async function openPosCashierSessionTx(
  tx: Prisma.TransactionClient,
  input: PosSessionOpenInput,
  actorUserId: string,
) {
  const [actor, activeSession, cashAccount] = await Promise.all([
    tx.user.findUnique({ where: { id: actorUserId }, select: { id: true, name: true, email: true, isActive: true } }),
    tx.posCashierSession.findFirst({ where: { cashierUserId: actorUserId, status: "OPEN" }, select: { id: true } }),
    tx.financeCashAccount.findUnique({
      where: { id: input.cashAccountId },
      include: { chartAccount: { select: { isActive: true, isGroup: true, type: true, normalSide: true } } },
    }),
  ]);

  if (!actor?.isActive) sessionError("المستخدم المنفذ غير موجود أو غير نشط.", "POS_SESSION_ACTOR_INVALID", 403);
  if (activeSession) sessionError("لديك وردية مفتوحة بالفعل. أغلق الوردية الحالية قبل فتح وردية جديدة.", "POS_SESSION_ALREADY_OPEN", 409);
  if (!cashAccount?.isActive || cashAccount.type !== "CASH" || !cashAccount.chartAccount.isActive || cashAccount.chartAccount.isGroup || cashAccount.chartAccount.type !== "ASSET" || cashAccount.chartAccount.normalSide !== "DEBIT") {
    sessionError("خزينة الوردية غير نشطة أو غير متاحة. اختر خزينة نقدية نشطة.", "POS_SESSION_CASH_ACCOUNT_UNAVAILABLE", 409);
  }

  const session = await tx.posCashierSession.create({
    data: {
      id: randomUUID(),
      number: await nextSessionNumber(tx),
      cashierUserId: actor.id,
      cashAccountId: cashAccount.id,
      openingFloat: new Prisma.Decimal(input.openingFloat),
      openingNotes: input.openingNotes,
    },
    include: SESSION_INCLUDE,
  });

  await tx.auditLog.create({
    data: {
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: "POS_CASHIER_SESSION_OPENED",
      entityType: "POS_CASHIER_SESSION",
      entityId: session.id,
      summary: `فتح الكاشير الوردية ${session.number} برصيد افتتاحي ${fixed(session.openingFloat)}.`,
      afterData: {
        number: session.number,
        cashAccountId: cashAccount.id,
        cashAccountName: cashAccount.name,
        openingFloat: fixed(session.openingFloat),
        openingNotes: session.openingNotes,
      },
    },
  });

  return sessionDto(tx, session);
}

export async function closePosCashierSession(
  input: PosSessionCloseInput,
  actorUserId: string,
) {
  try {
    return await getPrismaClient().$transaction(
      (tx) => closePosCashierSessionTx(tx, input, actorUserId),
      { isolationLevel: "Serializable", timeout: 20_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      sessionError("تزامن إغلاق الوردية مع عملية بيع. حدّث ملخص الوردية ثم أعد الإغلاق.", "POS_SESSION_CONCURRENT_UPDATE", 409);
    }
    throw error;
  }
}

export async function closePosCashierSessionTx(
  tx: Prisma.TransactionClient,
  input: PosSessionCloseInput,
  actorUserId: string,
) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "PosCashierSession"
    WHERE "id" = ${input.sessionId} AND "cashierUserId" = ${actorUserId}
    FOR UPDATE
  `);
  if (!locked[0]) {
    const existing = await tx.posCashierSession.findUnique({ where: { id: input.sessionId }, select: { cashierUserId: true } });
    if (existing && existing.cashierUserId !== actorUserId) {
      sessionError("لا تملك صلاحية إغلاق هذه الوردية.", "POS_SESSION_CLOSE_FORBIDDEN", 403);
    }
    sessionError("الوردية المطلوبة غير موجودة.", "POS_SESSION_NOT_FOUND", 404);
  }

  const session = await tx.posCashierSession.findUnique({ where: { id: input.sessionId }, include: SESSION_INCLUDE });
  if (!session) sessionError("الوردية المطلوبة غير موجودة.", "POS_SESSION_NOT_FOUND", 404);

  const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { id: true, name: true, email: true, isActive: true } });
  if (!actor?.isActive) sessionError("المستخدم المنفذ غير موجود أو غير نشط.", "POS_SESSION_ACTOR_INVALID", 403);
  if (session.status === "CLOSED") {
    if (session.closedByUserId !== actor.id) sessionError("لا تملك صلاحية عرض إغلاق هذه الوردية.", "POS_SESSION_CLOSE_FORBIDDEN", 403);
    return sessionDto(tx, session);
  }

  const summary = await summarizeSession(tx, session);
  const countedCash = new Prisma.Decimal(input.countedCash);
  const cashDifference = countedCash.minus(summary.expectedCash).toDecimalPlaces(2);
  const closedAt = new Date();
  const closed = await tx.posCashierSession.update({
    where: { id: session.id },
    data: {
      status: "CLOSED",
      closedByUserId: actor.id,
      expectedCash: summary.expectedCash,
      countedCash,
      cashDifference,
      closingNotes: input.closingNotes,
      closedAt,
    },
    include: SESSION_INCLUDE,
  });

  await tx.auditLog.create({
    data: {
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: "POS_CASHIER_SESSION_CLOSED",
      entityType: "POS_CASHIER_SESSION",
      entityId: session.id,
      summary: `إغلاق الوردية ${session.number}. المتوقع ${fixed(summary.expectedCash)}، الفعلي ${fixed(countedCash)}، الفرق ${fixed(cashDifference)}.`,
      beforeData: {
        status: "OPEN",
        openingFloat: fixed(session.openingFloat),
        expectedCash: fixed(summary.expectedCash),
      },
      afterData: {
        status: "CLOSED",
        closedAt: closedAt.toISOString(),
        expectedCash: fixed(summary.expectedCash),
        countedCash: fixed(countedCash),
        cashDifference: fixed(cashDifference),
        salesCount: summary.salesCount,
        salesTotal: fixed(summary.salesTotal),
        collectedTotal: fixed(summary.collectedTotal),
        payments: summary.payments,
        closingNotes: input.closingNotes,
      },
    },
  });

  return sessionDto(tx, closed);
}
