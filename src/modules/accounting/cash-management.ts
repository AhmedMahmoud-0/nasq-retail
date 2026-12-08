import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { createPostedJournalEntryTx } from "./journal-entries";
import type {
  CreateCashMovementInput,
  CreateFinanceCashAccountInput,
  CreateFinancePaymentMethodInput,
  UpdateFinanceCashAccountInput,
} from "./cash-management-validation";

type Actor = { id: string; name: string; email: string; isActive?: boolean };
const CASH_MOVEMENT_INCLUDE = {
  financeCashAccount: { select: { id: true, code: true, name: true, type: true } },
  paymentMethod: { select: { id: true, code: true, name: true } },
  counterAccount: { select: { id: true, code: true, name: true } },
  purchaseInvoice: { select: { id: true, number: true } },
  supplier: { select: { id: true, code: true, name: true } },
  journalEntry: { select: { id: true, number: true, status: true } },
} satisfies Prisma.CashMovementInclude;

type CashMovementRecord = Prisma.CashMovementGetPayload<{ include: typeof CASH_MOVEMENT_INCLUDE }>;

function cashError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}
function fixed(value: Prisma.Decimal): string { return value.toFixed(2); }
function movementNumber(id: string) { return `CM-${id.replaceAll("-", "").slice(0, 12).toUpperCase()}`; }

async function loadActor(tx: Prisma.TransactionClient, userId: string): Promise<Actor> {
  const actor = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, isActive: true } });
  if (!actor?.isActive) cashError("المستخدم المنفذ غير موجود أو غير نشط.", "CASH_ACTOR_INVALID", 403);
  return actor;
}
async function currentCurrency(tx: Prisma.TransactionClient) {
  await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "StoreSettings" WHERE "id" = 'default' FOR SHARE`);
  const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
  if (!settings?.currencyCode) cashError("حدد عملة النشاط قبل تسجيل حركات الأموال.", "CASH_CURRENCY_MISSING", 409);
  return settings.currencyCode;
}

async function syncCashSystemMapping(
  tx: Prisma.TransactionClient,
  type: "CASH" | "BANK",
  chartAccountId: string,
) {
  const existingUse = await tx.accountSystemMapping.findUnique({
    where: { chartAccountId },
    select: { key: true },
  });
  if (existingUse && existingUse.key !== type) {
    cashError("حساب دليل الحسابات مرتبط بوظيفة نظام أخرى ولا يمكن استخدامه للخزينة أو البنك.", "CASH_ACCOUNT_SYSTEM_MAPPING_CONFLICT", 409);
  }
  await tx.accountSystemMapping.upsert({
    where: { key: type },
    create: { key: type, chartAccountId },
    update: { chartAccountId },
  });
}

async function lockCashAccountBalance(tx: Prisma.TransactionClient, chartAccountId: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "ChartAccount" WHERE "id" = ${chartAccountId} FOR UPDATE
  `);
  if (!locked.length) cashError("حساب الخزينة أو البنك غير موجود في دليل الحسابات.", "CASH_ACCOUNT_CHART_ACCOUNT_INVALID", 409);
  const totals = await tx.journalEntryLine.aggregate({
    where: { chartAccountId, journalEntry: { status: "POSTED" } },
    _sum: { debit: true, credit: true },
  });
  return (totals._sum.debit ?? new Prisma.Decimal(0)).minus(totals._sum.credit ?? new Prisma.Decimal(0));
}
async function writeAudit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  afterData: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({ data: {
    actorUserId: actor.id, actorName: actor.name, actorEmail: actor.email,
    action, entityType, entityId, summary, afterData,
  } });
}

function movementDto(row: CashMovementRecord) {
  return {
    id: row.id,
    number: row.number,
    direction: row.direction,
    sourceType: row.sourceType,
    amount: fixed(row.amount),
    currencyCode: row.currencyCode,
    reference: row.reference,
    notes: row.notes,
    occurredAt: row.occurredAt.toISOString(),
    financeCashAccount: row.financeCashAccount,
    paymentMethod: row.paymentMethod,
    counterAccount: row.counterAccount,
    purchaseInvoice: row.purchaseInvoice,
    supplier: row.supplier,
    journalEntry: row.journalEntry,
    actorName: row.actorName,
  };
}

export async function getCashManagementSetup(search = "") {
  const prisma = getPrismaClient();
  const [accounts, methods, chartAccounts, movements, settings] = await Promise.all([
    prisma.financeCashAccount.findMany({
      orderBy: [{ type: "asc" }, { isDefault: "desc" }, { name: "asc" }],
      include: { chartAccount: { select: { id: true, code: true, name: true, type: true } }, _count: { select: { movements: true } } },
    }),
    prisma.financePaymentMethod.findMany({ orderBy: [{ isActive: "desc" }, { code: "asc" }] }),
    prisma.chartAccount.findMany({
      // Accounts mapped to operational control ledgers (sales, suppliers, inventory,
      // cash and bank) must be posted through their source workflows, not manual movements.
      where: { isActive: true, isGroup: false, systemMapping: null },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, type: true, normalSide: true },
    }),
    prisma.cashMovement.findMany({
      where: search.trim() ? { OR: [
        { number: { contains: search.trim().slice(0, 100), mode: "insensitive" } },
        { reference: { contains: search.trim().slice(0, 100), mode: "insensitive" } },
        { notes: { contains: search.trim().slice(0, 100), mode: "insensitive" } },
        { supplier: { name: { contains: search.trim().slice(0, 100), mode: "insensitive" } } },
        { purchaseInvoice: { number: { contains: search.trim().slice(0, 100), mode: "insensitive" } } },
      ] } : undefined,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: CASH_MOVEMENT_INCLUDE,
    }),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);
  const accountIds = accounts.map((account) => account.chartAccountId);
  const balances = new Map<string, Prisma.Decimal>(accountIds.map((id) => [id, new Prisma.Decimal(0)]));
  if (accountIds.length) {
    const lines = await prisma.journalEntryLine.findMany({
      where: { chartAccountId: { in: accountIds }, journalEntry: { status: "POSTED" } },
      select: { chartAccountId: true, debit: true, credit: true },
    });
    for (const line of lines) {
      const prior = balances.get(line.chartAccountId) ?? new Prisma.Decimal(0);
      balances.set(line.chartAccountId, prior.plus(line.debit).minus(line.credit));
    }
  }
  return {
    currencyCode: settings?.currencyCode ?? null,
    accounts: accounts.map((account) => ({
      id: account.id, code: account.code, name: account.name, type: account.type,
      bankName: account.bankName, accountHolder: account.accountHolder,
      accountReference: account.accountReference, isDefault: account.isDefault,
      isActive: account.isActive, movementCount: account._count.movements,
      chartAccount: account.chartAccount, balance: fixed(balances.get(account.chartAccountId) ?? new Prisma.Decimal(0)),
    })),
    paymentMethods: methods.map((method) => ({
      id: method.id, code: method.code, name: method.name,
      requiresReference: method.requiresReference, isActive: method.isActive,
    })),
    chartAccounts: chartAccounts.map((account) => ({ ...account })),
    movements: movements.map(movementDto),
  };
}

export async function getPaymentOptions() {
  const prisma = getPrismaClient();
  const [accounts, methods] = await Promise.all([
    prisma.financeCashAccount.findMany({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { name: "asc" }], select: { id: true, code: true, name: true, type: true, isDefault: true, chartAccountId: true } }),
    prisma.financePaymentMethod.findMany({ where: { isActive: true }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true, requiresReference: true } }),
  ]);
  const accountIds = accounts.map((account) => account.chartAccountId);
  const balances = new Map<string, Prisma.Decimal>(accountIds.map((id) => [id, new Prisma.Decimal(0)]));
  if (accountIds.length) {
    const lines = await prisma.journalEntryLine.findMany({
      where: { chartAccountId: { in: accountIds }, journalEntry: { status: "POSTED" } },
      select: { chartAccountId: true, debit: true, credit: true },
    });
    for (const line of lines) {
      const prior = balances.get(line.chartAccountId) ?? new Prisma.Decimal(0);
      balances.set(line.chartAccountId, prior.plus(line.debit).minus(line.credit));
    }
  }
  return {
    cashAccounts: accounts.map(({ chartAccountId, ...account }) => ({ ...account, balance: fixed(balances.get(chartAccountId) ?? new Prisma.Decimal(0)) })),
    paymentMethods: methods,
  };
}

export async function createFinanceCashAccount(input: CreateFinanceCashAccountInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const chart = await tx.chartAccount.findUnique({ where: { id: input.chartAccountId } });
    if (!chart || !chart.isActive || chart.isGroup || chart.type !== "ASSET" || chart.normalSide !== "DEBIT") {
      cashError("اختر حساب أصول تفصيليًا ونشطًا من دليل الحسابات.", "CASH_ACCOUNT_CHART_ACCOUNT_INVALID", 400);
    }
    const exists = await tx.financeCashAccount.findUnique({ where: { chartAccountId: chart.id }, select: { id: true } });
    if (exists) cashError("حساب دليل الحسابات مرتبط بالفعل بحساب خزينة أو بنك.", "CASH_ACCOUNT_CHART_ACCOUNT_TAKEN", 409);
    const systemMapping = await tx.accountSystemMapping.findUnique({ where: { chartAccountId: chart.id }, select: { key: true } });
    if (systemMapping && systemMapping.key !== input.type) {
      cashError("حساب دليل الحسابات مرتبط بوظيفة نظام أخرى.", "CASH_ACCOUNT_SYSTEM_MAPPING_CONFLICT", 409);
    }
    if (input.type === "CASH" && (input.bankName || input.accountReference)) {
      cashError("بيانات البنك لا تُستخدم مع حسابات الخزينة النقدية.", "CASH_ACCOUNT_BANK_DETAILS_INVALID", 400);
    }
    const hasDefault = await tx.financeCashAccount.findFirst({ where: { type: input.type, isDefault: true }, select: { id: true } });
    const makeDefault = input.isDefault || !hasDefault;
    if (makeDefault) await tx.financeCashAccount.updateMany({ where: { type: input.type }, data: { isDefault: false } });
    const account = await tx.financeCashAccount.create({ data: {
      code: input.code, name: input.name, type: input.type, chartAccountId: chart.id,
      bankName: input.bankName, accountHolder: input.accountHolder, accountReference: input.accountReference,
      isDefault: makeDefault, createdByUserId: actor.id,
    }, include: { chartAccount: { select: { id: true, code: true, name: true, type: true } } } });
    if (makeDefault) await syncCashSystemMapping(tx, account.type, account.chartAccountId);
    await writeAudit(tx, actor, "FINANCE_CASH_ACCOUNT_CREATED", "FINANCE_CASH_ACCOUNT", account.id,
      `إضافة حساب ${account.name}.`, { code: account.code, name: account.name, type: account.type, isDefault: account.isDefault, chartAccountCode: account.chartAccount.code });
    return { id: account.id, code: account.code, name: account.name, type: account.type, chartAccount: account.chartAccount, isDefault: account.isDefault, isActive: account.isActive };
  });
}

export async function updateFinanceCashAccount(accountId: string, input: UpdateFinanceCashAccountInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const current = await tx.financeCashAccount.findUnique({ where: { id: accountId } });
    if (!current) cashError("حساب الخزينة أو البنك غير موجود.", "CASH_ACCOUNT_NOT_FOUND", 404);
    const willBeActive = input.isActive ?? current.isActive;
    if (input.isActive === false && current.isActive) {
      const balance = await lockCashAccountBalance(tx, current.chartAccountId);
      if (!balance.isZero()) {
        cashError(`لا يمكن تعطيل الحساب قبل تصفية رصيده الحالي ${fixed(balance)}.`, "CASH_ACCOUNT_NON_ZERO_BALANCE", 409);
      }
    }
    if (input.isDefault === true && !willBeActive) cashError("لا يمكن جعل حساب غير نشط افتراضيًا.", "CASH_ACCOUNT_DEFAULT_INACTIVE", 409);
    if (current.type === "CASH" && (input.bankName || input.accountReference)) {
      cashError("بيانات البنك لا تُستخدم مع حسابات الخزينة النقدية.", "CASH_ACCOUNT_BANK_DETAILS_INVALID", 400);
    }
    let reassignedDefaultAccountId: string | null = input.isDefault === true ? accountId : null;
    if (input.isActive === false && current.isDefault) {
      const alternate = await tx.financeCashAccount.findFirst({ where: { type: current.type, isActive: true, isDefault: false, id: { not: accountId } }, orderBy: { createdAt: "asc" } });
      if (!alternate) cashError("أضف حسابًا بديلًا واجعله افتراضيًا قبل تعطيل الحساب الافتراضي الوحيد.", "CASH_ACCOUNT_DEFAULT_REQUIRED", 409);
      await tx.financeCashAccount.update({ where: { id: accountId }, data: { isDefault: false } });
      await tx.financeCashAccount.update({ where: { id: alternate.id }, data: { isDefault: true } });
      reassignedDefaultAccountId = alternate.id;
    }
    if (input.isDefault === false && current.isDefault && input.isActive !== false) {
      cashError("اختر حسابًا بديلًا واجعله افتراضيًا قبل إزالة الصفة الافتراضية من هذا الحساب.", "CASH_ACCOUNT_DEFAULT_REQUIRED", 409);
    }
    if (input.isDefault === true) await tx.financeCashAccount.updateMany({ where: { type: current.type, id: { not: accountId } }, data: { isDefault: false } });
    const updated = await tx.financeCashAccount.update({ where: { id: accountId }, data: input });
    if (input.isDefault === true) await syncCashSystemMapping(tx, updated.type, updated.chartAccountId);
    else if (input.isActive === false && current.isDefault && reassignedDefaultAccountId) {
      const reassigned = await tx.financeCashAccount.findUniqueOrThrow({ where: { id: reassignedDefaultAccountId }, select: { chartAccountId: true } });
      await syncCashSystemMapping(tx, updated.type, reassigned.chartAccountId);
    }
    await writeAudit(tx, actor, "FINANCE_CASH_ACCOUNT_UPDATED", "FINANCE_CASH_ACCOUNT", accountId,
      `تحديث حساب ${updated.name}.`, { name: updated.name, isDefault: updated.isDefault, isActive: updated.isActive });
    return { id: updated.id, code: updated.code, name: updated.name, type: updated.type, isDefault: updated.isDefault, isActive: updated.isActive, defaultAccountId: reassignedDefaultAccountId };
  });
}

export async function createFinancePaymentMethod(input: CreateFinancePaymentMethodInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const method = await tx.financePaymentMethod.create({ data: input });
    await writeAudit(tx, actor, "FINANCE_PAYMENT_METHOD_CREATED", "FINANCE_PAYMENT_METHOD", method.id,
      `إضافة طريقة الدفع ${method.name}.`, { code: method.code, name: method.name, requiresReference: method.requiresReference });
    return method;
  });
}

export async function updateFinancePaymentMethod(methodId: string, input: { name?: string; requiresReference?: boolean; isActive?: boolean }, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const current = await tx.financePaymentMethod.findUnique({ where: { id: methodId } });
    if (!current) cashError("طريقة الدفع غير موجودة.", "PAYMENT_METHOD_NOT_FOUND", 404);
    if (input.isActive === false) {
      const activeCount = await tx.financePaymentMethod.count({ where: { isActive: true } });
      if (current.isActive && activeCount <= 1) cashError("يجب الإبقاء على طريقة دفع واحدة نشطة على الأقل.", "PAYMENT_METHOD_LAST_ACTIVE", 409);
    }
    const updated = await tx.financePaymentMethod.update({ where: { id: methodId }, data: input });
    await writeAudit(tx, actor, "FINANCE_PAYMENT_METHOD_UPDATED", "FINANCE_PAYMENT_METHOD", methodId,
      `تحديث طريقة الدفع ${updated.name}.`, { name: updated.name, requiresReference: updated.requiresReference, isActive: updated.isActive });
    return { id: updated.id, code: updated.code, name: updated.name, requiresReference: updated.requiresReference, isActive: updated.isActive };
  });
}

export async function recordCashMovement(input: CreateCashMovementInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const currencyCode = await currentCurrency(tx);
    const [cashAccount, method, counterAccount] = await Promise.all([
      tx.financeCashAccount.findUnique({ where: { id: input.financeCashAccountId }, include: { chartAccount: true } }),
      tx.financePaymentMethod.findUnique({ where: { id: input.paymentMethodId } }),
      tx.chartAccount.findUnique({ where: { id: input.counterAccountId } }),
    ]);
    if (!cashAccount?.isActive || !cashAccount.chartAccount.isActive || cashAccount.chartAccount.isGroup || cashAccount.chartAccount.type !== "ASSET" || cashAccount.chartAccount.normalSide !== "DEBIT") {
      cashError("حساب الخزينة أو البنك غير نشط أو غير متاح.", "CASH_ACCOUNT_UNAVAILABLE", 409);
    }
    if (!method?.isActive) cashError("طريقة الدفع غير نشطة أو غير موجودة.", "PAYMENT_METHOD_UNAVAILABLE", 409);
    if (method.requiresReference && !input.reference?.trim()) cashError("مرجع الحركة مطلوب لطريقة الدفع المختارة.", "CASH_REFERENCE_REQUIRED", 400);
    if (!counterAccount?.isActive || counterAccount.isGroup || counterAccount.id === cashAccount.chartAccountId) {
      cashError("اختر حسابًا مقابلًا تفصيليًا ونشطًا مختلفًا عن حساب الخزينة أو البنك.", "CASH_COUNTER_ACCOUNT_INVALID", 400);
    }
    const counterIsCashAccount = await tx.financeCashAccount.findUnique({ where: { chartAccountId: counterAccount.id }, select: { id: true } });
    if (counterIsCashAccount) cashError("اختر حسابًا محاسبيًا مقابلًا، وليس حساب خزينة أو بنك آخر. تحويلات الحسابات تُسجل ضمن وظيفة التحويلات.", "CASH_COUNTER_ACCOUNT_IS_CASH", 400);
    const counterMapping = await tx.accountSystemMapping.findUnique({ where: { chartAccountId: counterAccount.id }, select: { key: true } });
    if (counterMapping && ["SUPPLIERS", "SALES", "INVENTORY", "INVENTORY_TRANSIT"].includes(counterMapping.key)) {
      cashError("هذا حساب رقابي مرتبط بمستندات تشغيلية. سجّل الحركة من الفاتورة أو المعاملة المصدرية حتى تتحدث السجلات الفرعية والمخزون معًا.", "CASH_COUNTER_ACCOUNT_REQUIRES_SOURCE", 409);
    }
    const cashBalance = await lockCashAccountBalance(tx, cashAccount.chartAccountId);
    const amount = new Prisma.Decimal(input.amount);
    if (input.direction === "PAYMENT" && amount.greaterThan(cashBalance)) {
      cashError(`رصيد الحساب غير كافٍ. الرصيد الحالي ${fixed(cashBalance)} ${currencyCode}.`, "CASH_INSUFFICIENT_BALANCE", 409);
    }
    const movementId = randomUUID();
    const number = movementNumber(movementId);
    const journal = await createPostedJournalEntryTx(tx, actor, {
      sourceType: "CASH_MOVEMENT", sourceId: movementId,
      entryDate: new Date(input.occurredAt),
      description: input.direction === "RECEIPT" ? `إثبات مقبوضات ${number}.` : `إثبات مدفوعات ${number}.`,
      reference: input.reference,
      currencyCode,
      lines: input.direction === "RECEIPT" ? [
        { chartAccountId: cashAccount.chartAccountId, debit: amount, credit: "0.00", description: "الخزينة أو البنك" },
        { chartAccountId: counterAccount.id, debit: "0.00", credit: amount, description: "الحساب المقابل" },
      ] : [
        { chartAccountId: counterAccount.id, debit: amount, credit: "0.00", description: "الحساب المقابل" },
        { chartAccountId: cashAccount.chartAccountId, debit: "0.00", credit: amount, description: "الخزينة أو البنك" },
      ],
    });
    const movement = await tx.cashMovement.create({ data: {
      id: movementId, number, direction: input.direction, sourceType: "MANUAL", sourceId: movementId,
      financeCashAccountId: cashAccount.id, paymentMethodId: method.id, counterAccountId: counterAccount.id,
      journalEntryId: journal.id, amount, currencyCode, reference: input.reference, notes: input.notes,
      occurredAt: new Date(input.occurredAt), actorUserId: actor.id, actorName: actor.name, actorEmail: actor.email,
    }, include: CASH_MOVEMENT_INCLUDE });
    await writeAudit(tx, actor, "CASH_MOVEMENT_RECORDED", "CASH_MOVEMENT", movement.id,
      `تسجيل ${input.direction === "RECEIPT" ? "مقبوضات" : "مدفوعات"} بقيمة ${fixed(amount)} ${currencyCode}.`,
      { number, direction: input.direction, amount: fixed(amount), currencyCode, financeCashAccount: cashAccount.name, counterAccount: counterAccount.code, journalEntryNumber: journal.number });
    return movementDto(movement);
  });
}

export async function postPurchasePaymentCashMovementTx(
  tx: Prisma.TransactionClient,
  actor: Actor,
  input: {
    paymentId: string; invoiceId: string; invoiceNumber: string; supplierId: string; supplierName: string;
    cashAccountId: string; methodCode: string; amount: Prisma.Decimal; reference: string | null; notes: string | null; paidAt: Date; currencyCode: string;
  },
) {
  const [cashAccount, method, supplierMapping] = await Promise.all([
    tx.financeCashAccount.findUnique({ where: { id: input.cashAccountId }, include: { chartAccount: true } }),
    tx.financePaymentMethod.findUnique({ where: { code: input.methodCode } }),
    tx.accountSystemMapping.findUnique({ where: { key: "SUPPLIERS" }, include: { chartAccount: true } }),
  ]);
  if (!cashAccount?.isActive || !cashAccount.chartAccount.isActive || cashAccount.chartAccount.isGroup || cashAccount.chartAccount.type !== "ASSET" || cashAccount.chartAccount.normalSide !== "DEBIT") cashError("حساب الخزينة أو البنك غير نشط أو غير متاح.", "CASH_ACCOUNT_UNAVAILABLE", 409);
  if (!method?.isActive) cashError("طريقة الدفع غير نشطة أو غير موجودة.", "PAYMENT_METHOD_UNAVAILABLE", 409);
  if (method.requiresReference && !input.reference?.trim()) cashError("مرجع الدفع مطلوب لطريقة الدفع المختارة.", "CASH_REFERENCE_REQUIRED", 400);
  if (!supplierMapping?.chartAccount.isActive || supplierMapping.chartAccount.isGroup) cashError("حساب الموردين غير مضبوط في دليل الحسابات.", "CASH_SUPPLIER_ACCOUNT_MISSING", 409);
  const cashBalance = await lockCashAccountBalance(tx, cashAccount.chartAccountId);
  if (input.amount.greaterThan(cashBalance)) {
    cashError(`رصيد ${cashAccount.name} غير كافٍ. الرصيد الحالي ${fixed(cashBalance)} ${input.currencyCode}.`, "CASH_INSUFFICIENT_BALANCE", 409);
  }
  const number = movementNumber(input.paymentId);
  const journal = await createPostedJournalEntryTx(tx, actor, {
    sourceType: "PURCHASE_PAYMENT", sourceId: input.paymentId,
    entryDate: input.paidAt,
    description: `سداد دفعة للمورد ${input.supplierName} عن فاتورة ${input.invoiceNumber}.`,
    reference: input.reference ?? input.invoiceNumber,
    currencyCode: input.currencyCode,
    lines: [
      { chartAccountId: supplierMapping.chartAccountId, debit: input.amount, credit: "0.00", description: "تخفيض التزام المورد" },
      { chartAccountId: cashAccount.chartAccountId, debit: "0.00", credit: input.amount, description: "صرف من الخزينة أو البنك" },
    ],
  });
  await tx.cashMovement.create({ data: {
    number, direction: "PAYMENT", sourceType: "PURCHASE_PAYMENT", sourceId: input.paymentId,
    financeCashAccountId: cashAccount.id, paymentMethodId: method.id,
    counterAccountId: supplierMapping.chartAccountId,
    purchasePaymentId: input.paymentId, purchaseInvoiceId: input.invoiceId, supplierId: input.supplierId,
    journalEntryId: journal.id, amount: input.amount, currencyCode: input.currencyCode,
    reference: input.reference, notes: input.notes, occurredAt: input.paidAt,
    actorUserId: actor.id, actorName: actor.name, actorEmail: actor.email,
  } });
  await writeAudit(tx, actor, "CASH_MOVEMENT_RECORDED", "CASH_MOVEMENT", input.paymentId,
    `تسجيل سداد المورد ${input.supplierName} بقيمة ${fixed(input.amount)} ${input.currencyCode}.`,
    { number, direction: "PAYMENT", amount: fixed(input.amount), currencyCode: input.currencyCode, cashAccount: cashAccount.name, paymentMethod: method.name, journalEntryNumber: journal.number, invoiceNumber: input.invoiceNumber });
  return { number, journalEntryNumber: journal.number, cashAccountName: cashAccount.name, paymentMethodName: method.name };
}
