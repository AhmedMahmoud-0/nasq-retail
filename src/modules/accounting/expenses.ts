import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { createPostedJournalEntryTx } from "./journal-entries";
import type {
  CreateExpenseCategoryInput,
  CreateExpenseInput,
  UpdateExpenseCategoryInput,
} from "./expense-validation";
import {
  detectExpenseAttachmentMimeType,
  EXPENSE_ATTACHMENT_MAX_BYTES,
  normalizeExpenseAttachmentFileName,
  type ExpenseAttachmentMimeType,
} from "./expense-attachment-validation";

type Actor = { id: string; name: string; email: string; isActive?: boolean };
type ExpenseAttachmentInput = { data: Uint8Array; mimeType: ExpenseAttachmentMimeType; fileName: string };

const EXPENSE_SELECT = {
  id: true,
  number: true,
  categoryCodeSnapshot: true,
  categoryNameSnapshot: true,
  amount: true,
  currencyCode: true,
  reference: true,
  notes: true,
  occurredAt: true,
  attachmentMimeType: true,
  attachmentFileName: true,
  attachmentSizeBytes: true,
  actorName: true,
  createdAt: true,
  category: { select: { id: true, chartAccount: { select: { id: true, code: true, name: true } } } },
  financeCashAccount: { select: { id: true, code: true, name: true, type: true } },
  paymentMethod: { select: { id: true, code: true, name: true, requiresReference: true } },
  cashMovement: { select: { id: true, number: true, journalEntry: { select: { id: true, number: true, status: true } } } },
} satisfies Prisma.ExpenseSelect;

type ExpenseRecord = Prisma.ExpenseGetPayload<{ select: typeof EXPENSE_SELECT }>;

function expenseError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function money(value: Prisma.Decimal) { return value.toFixed(2); }
function expenseNumber(id: string) { return `EXP-${id.replaceAll("-", "").slice(0, 12).toUpperCase()}`; }
function cashMovementNumber(id: string) { return `CM-${id.replaceAll("-", "").slice(0, 12).toUpperCase()}`; }

function copyAttachmentBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  result.set(bytes);
  return result;
}

async function loadActor(tx: Prisma.TransactionClient, userId: string): Promise<Actor> {
  const actor = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!actor || !actor.isActive) expenseError("المستخدم المنفذ غير موجود أو غير نشط.", "EXPENSE_ACTOR_INVALID", 403);
  return actor;
}

async function writeExpenseAudit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  afterData: Prisma.InputJsonObject,
  beforeData?: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: {
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action,
      entityType,
      entityId,
      summary,
      beforeData,
      afterData,
    },
  });
}

async function lockCashAccountBalance(tx: Prisma.TransactionClient, chartAccountId: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "ChartAccount" WHERE "id" = ${chartAccountId} FOR UPDATE
  `);
  if (!locked.length) expenseError("حساب الخزينة أو البنك غير موجود في دليل الحسابات.", "EXPENSE_CASH_ACCOUNT_NOT_FOUND", 409);
  const totals = await tx.journalEntryLine.aggregate({
    where: { chartAccountId, journalEntry: { status: "POSTED" } },
    _sum: { debit: true, credit: true },
  });
  return (totals._sum.debit ?? new Prisma.Decimal(0)).minus(totals._sum.credit ?? new Prisma.Decimal(0));
}

function expenseDto(row: ExpenseRecord) {
  return {
    id: row.id,
    number: row.number,
    category: {
      id: row.category.id,
      code: row.categoryCodeSnapshot,
      name: row.categoryNameSnapshot,
      chartAccount: row.category.chartAccount,
    },
    cashAccount: row.financeCashAccount,
    paymentMethod: row.paymentMethod,
    amount: money(row.amount),
    currencyCode: row.currencyCode,
    reference: row.reference,
    notes: row.notes,
    occurredAt: row.occurredAt.toISOString(),
    attachment: row.attachmentFileName && row.attachmentMimeType ? {
      fileName: row.attachmentFileName,
      mimeType: row.attachmentMimeType,
      sizeBytes: row.attachmentSizeBytes ?? 0,
      url: `/api/admin/finance/expenses/${encodeURIComponent(row.id)}/attachment`,
    } : null,
    cashMovement: row.cashMovement ? {
      id: row.cashMovement.id,
      number: row.cashMovement.number,
      journalEntry: row.cashMovement.journalEntry,
    } : null,
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getExpenseManagementSetup(search = "") {
  const prisma = getPrismaClient();
  const term = search.trim().slice(0, 100);
  const [categories, chartAccounts, expenses, settings] = await Promise.all([
    prisma.expenseCategory.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        chartAccount: { select: { id: true, code: true, name: true, type: true } },
        _count: { select: { expenses: true } },
      },
    }),
    prisma.chartAccount.findMany({
      where: {
        type: "EXPENSE",
        normalSide: "DEBIT",
        isActive: true,
        isGroup: false,
        isSystem: false,
        systemMapping: null,
        financeCashAccount: null,
        expenseCategory: null,
      },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, type: true, normalSide: true },
    }),
    prisma.expense.findMany({
      where: term ? {
        OR: [
          { number: { contains: term, mode: "insensitive" } },
          { categoryCodeSnapshot: { contains: term, mode: "insensitive" } },
          { categoryNameSnapshot: { contains: term, mode: "insensitive" } },
          { reference: { contains: term, mode: "insensitive" } },
          { notes: { contains: term, mode: "insensitive" } },
          { financeCashAccount: { is: { name: { contains: term, mode: "insensitive" } } } },
          { paymentMethod: { is: { name: { contains: term, mode: "insensitive" } } } },
        ],
      } : undefined,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      take: 200,
      select: EXPENSE_SELECT,
    }),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);

  return {
    categories: categories.map((category) => ({
      id: category.id,
      code: category.code,
      name: category.name,
      chartAccount: category.chartAccount,
      isActive: category.isActive,
      expenseCount: category._count.expenses,
      createdAt: category.createdAt.toISOString(),
      updatedAt: category.updatedAt.toISOString(),
    })),
    chartAccounts,
    expenses: expenses.map(expenseDto),
    currencyCode: settings?.currencyCode ?? null,
  };
}

export async function createExpenseCategory(input: CreateExpenseCategoryInput, actorUserId: string) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      const actor = await loadActor(tx, actorUserId);
      const account = await tx.chartAccount.findUnique({
        where: { id: input.chartAccountId },
        include: { systemMapping: { select: { key: true } }, financeCashAccount: { select: { id: true } }, expenseCategory: { select: { id: true } } },
      });
      if (!account || !account.isActive || account.isGroup || account.isSystem || account.type !== "EXPENSE" || account.normalSide !== "DEBIT"
        || account.systemMapping || account.financeCashAccount || account.expenseCategory) {
        expenseError("اختر حساب مصروفات تفصيليًا ونشطًا وغير مرتبط بوظيفة أخرى أو بتصنيف مصروف قائم.", "EXPENSE_CATEGORY_ACCOUNT_INVALID", 400);
      }
      const category = await tx.expenseCategory.create({
        data: { code: input.code, name: input.name, chartAccountId: account.id },
        include: { chartAccount: { select: { id: true, code: true, name: true } } },
      });
      await writeExpenseAudit(tx, actor, "EXPENSE_CATEGORY_CREATED", "EXPENSE_CATEGORY", category.id,
        `إضافة تصنيف المصروف ${category.name}.`,
        { code: category.code, name: category.name, chartAccountId: account.id, chartAccountCode: account.code });
      return {
        id: category.id,
        code: category.code,
        name: category.name,
        chartAccount: category.chartAccount,
        isActive: category.isActive,
        expenseCount: 0,
        createdAt: category.createdAt.toISOString(),
        updatedAt: category.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      expenseError("كود تصنيف المصروف أو الحساب المحاسبي مستخدم بالفعل.", "EXPENSE_CATEGORY_DUPLICATE", 409);
    }
    throw error;
  }
}

export async function updateExpenseCategory(categoryId: string, input: UpdateExpenseCategoryInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const existing = await tx.expenseCategory.findUnique({
      where: { id: categoryId },
      include: { chartAccount: { select: { id: true, code: true, name: true } } },
    });
    if (!existing) expenseError("تصنيف المصروف غير موجود.", "EXPENSE_CATEGORY_NOT_FOUND", 404);
    const updated = await tx.expenseCategory.update({ where: { id: categoryId }, data: input, include: { chartAccount: { select: { id: true, code: true, name: true } } } });
    await writeExpenseAudit(tx, actor, "EXPENSE_CATEGORY_UPDATED", "EXPENSE_CATEGORY", categoryId,
      `تحديث تصنيف المصروف ${updated.name}.`,
      { name: updated.name, isActive: updated.isActive },
      { name: existing.name, isActive: existing.isActive });
    const expenseCount = await tx.expense.count({ where: { categoryId } });
    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      chartAccount: updated.chartAccount,
      isActive: updated.isActive,
      expenseCount,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  });
}

export async function recordExpense(
  input: CreateExpenseInput,
  actorUserId: string,
  attachment?: ExpenseAttachmentInput,
) {
  if (attachment) {
    if (attachment.data.byteLength < 1 || attachment.data.byteLength > EXPENSE_ATTACHMENT_MAX_BYTES) {
      expenseError("حجم المرفق يجب ألا يتجاوز 5 ميجابايت.", "EXPENSE_ATTACHMENT_SIZE_INVALID", 400);
    }
    if (detectExpenseAttachmentMimeType(attachment.data) !== attachment.mimeType) {
      expenseError("صيغة المرفق غير صحيحة أو غير مدعومة.", "EXPENSE_ATTACHMENT_TYPE_INVALID", 400);
    }
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "StoreSettings" WHERE "id" = 'default' FOR SHARE`);
    const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
    if (!settings?.currencyCode) expenseError("حدد عملة النشاط قبل تسجيل المصروفات.", "EXPENSE_CURRENCY_MISSING", 409);

    const [category, cashAccount, paymentMethod] = await Promise.all([
      tx.expenseCategory.findUnique({
        where: { id: input.categoryId },
        include: {
          chartAccount: {
            include: {
              systemMapping: true,
              financeCashAccount: { select: { id: true } },
            },
          },
        },
      }),
      tx.financeCashAccount.findUnique({ where: { id: input.financeCashAccountId }, include: { chartAccount: true } }),
      tx.financePaymentMethod.findUnique({ where: { id: input.paymentMethodId } }),
    ]);
    if (!category?.isActive || !category.chartAccount.isActive || category.chartAccount.isGroup || category.chartAccount.isSystem
      || category.chartAccount.systemMapping || category.chartAccount.financeCashAccount
      || category.chartAccount.type !== "EXPENSE" || category.chartAccount.normalSide !== "DEBIT") {
      expenseError("تصنيف المصروف أو حسابه المحاسبي غير نشط أو غير صالح.", "EXPENSE_CATEGORY_UNAVAILABLE", 409);
    }
    if (!cashAccount?.isActive || !cashAccount.chartAccount.isActive || cashAccount.chartAccount.isGroup
      || cashAccount.chartAccount.type !== "ASSET" || cashAccount.chartAccount.normalSide !== "DEBIT") {
      expenseError("حساب الخزينة أو البنك غير نشط أو غير متاح.", "EXPENSE_CASH_ACCOUNT_UNAVAILABLE", 409);
    }
    if (!paymentMethod?.isActive) expenseError("طريقة الدفع غير نشطة أو غير موجودة.", "EXPENSE_PAYMENT_METHOD_UNAVAILABLE", 409);
    if (paymentMethod.requiresReference && !input.reference?.trim()) {
      expenseError("مرجع الحركة مطلوب لطريقة الدفع المختارة.", "EXPENSE_REFERENCE_REQUIRED", 400);
    }

    const balance = await lockCashAccountBalance(tx, cashAccount.chartAccountId);
    const value = new Prisma.Decimal(input.amount);
    if (value.greaterThan(balance)) {
      expenseError(`رصيد الحساب غير كافٍ. الرصيد الحالي ${money(balance)} ${settings.currencyCode}.`, "EXPENSE_INSUFFICIENT_BALANCE", 409);
    }

    const expenseId = randomUUID();
    const number = expenseNumber(expenseId);
    const expense = await tx.expense.create({
      data: {
        id: expenseId,
        number,
        categoryId: category.id,
        categoryCodeSnapshot: category.code,
        categoryNameSnapshot: category.name,
        financeCashAccountId: cashAccount.id,
        paymentMethodId: paymentMethod.id,
        amount: value,
        currencyCode: settings.currencyCode,
        reference: input.reference,
        notes: input.notes,
        occurredAt: new Date(input.occurredAt),
        attachmentData: attachment ? copyAttachmentBytes(attachment.data) : undefined,
        attachmentMimeType: attachment?.mimeType,
        attachmentFileName: attachment ? normalizeExpenseAttachmentFileName(attachment.fileName) : undefined,
        attachmentSizeBytes: attachment?.data.byteLength,
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
      select: { id: true },
    });

    const journal = await createPostedJournalEntryTx(tx, actor, {
      sourceType: "EXPENSE",
      sourceId: expense.id,
      entryDate: new Date(input.occurredAt),
      description: `مصروف ${number} - ${category.name}.`,
      reference: input.reference,
      currencyCode: settings.currencyCode,
      lines: [
        { chartAccountId: category.chartAccountId, debit: value, credit: "0.00", description: `مصروف ${category.name}` },
        { chartAccountId: cashAccount.chartAccountId, debit: "0.00", credit: value, description: "صرف من الخزينة أو البنك" },
      ],
    });

    const movementId = randomUUID();
    await tx.cashMovement.create({
      data: {
        id: movementId,
        number: cashMovementNumber(movementId),
        direction: "PAYMENT",
        sourceType: "EXPENSE_PAYMENT",
        sourceId: expense.id,
        expenseId: expense.id,
        financeCashAccountId: cashAccount.id,
        paymentMethodId: paymentMethod.id,
        counterAccountId: category.chartAccountId,
        journalEntryId: journal.id,
        amount: value,
        currencyCode: settings.currencyCode,
        reference: input.reference,
        notes: input.notes,
        occurredAt: new Date(input.occurredAt),
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
    });

    await writeExpenseAudit(tx, actor, "EXPENSE_RECORDED", "EXPENSE", expense.id,
      `تسجيل المصروف ${number} بقيمة ${money(value)} ${settings.currencyCode}.`,
      {
        number,
        categoryId: category.id,
        categoryCode: category.code,
        categoryName: category.name,
        amount: money(value),
        currencyCode: settings.currencyCode,
        cashAccountId: cashAccount.id,
        cashAccountName: cashAccount.name,
        paymentMethod: paymentMethod.name,
        journalEntryNumber: journal.number,
        attachmentFileName: attachment ? normalizeExpenseAttachmentFileName(attachment.fileName) : null,
      });

    const created = await tx.expense.findUniqueOrThrow({ where: { id: expense.id }, select: EXPENSE_SELECT });
    return expenseDto(created);
  });
}

export async function getExpenseAttachment(expenseId: string) {
  const expense = await getPrismaClient().expense.findUnique({
    where: { id: expenseId },
    select: { attachmentData: true, attachmentMimeType: true, attachmentFileName: true, attachmentSizeBytes: true },
  });
  if (!expense?.attachmentData || !expense.attachmentMimeType || !expense.attachmentFileName) {
    expenseError("مرفق المصروف غير موجود.", "EXPENSE_ATTACHMENT_NOT_FOUND", 404);
  }
  const data = new Uint8Array(new ArrayBuffer(expense.attachmentData.byteLength));
  data.set(expense.attachmentData);
  return {
    data: data.buffer,
    mimeType: expense.attachmentMimeType,
    fileName: expense.attachmentFileName,
    sizeBytes: expense.attachmentSizeBytes ?? expense.attachmentData.byteLength,
  };
}
