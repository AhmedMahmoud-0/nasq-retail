import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { postOpeningBalancesJournalTx } from "./journal-entries";
import type {
  CreateChartAccountInput,
  UpdateChartAccountInput,
  UpdateOpeningBalanceLineInput,
  SystemAccountKeyInput,
} from "./chart-of-accounts-validation";

const OPENING_SET_ID = "initial";
const EXPECTED_MAPPING_TYPES: Record<SystemAccountKeyInput, "ASSET" | "LIABILITY" | "REVENUE"> = {
  CASH: "ASSET",
  BANK: "ASSET",
  INVENTORY: "ASSET",
  INVENTORY_TRANSIT: "ASSET",
  SALES: "REVENUE",
  SUPPLIERS: "LIABILITY",
};

export const SYSTEM_ACCOUNT_LABELS: Record<SystemAccountKeyInput, string> = {
  CASH: "الخزينة النقدية",
  BANK: "حسابات البنوك",
  INVENTORY: "المخزون",
  INVENTORY_TRANSIT: "مخزون بالطريق",
  SALES: "المبيعات",
  SUPPLIERS: "الموردون",
};

export const CHART_ACCOUNT_TYPE_LABELS = {
  ASSET: "الأصول",
  LIABILITY: "الخصوم",
  EQUITY: "حقوق الملكية",
  REVENUE: "الإيرادات",
  EXPENSE: "المصروفات",
} as const;

function accountError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function normalSideForType(type: CreateChartAccountInput["type"]): "DEBIT" | "CREDIT" {
  return type === "ASSET" || type === "EXPENSE" ? "DEBIT" : "CREDIT";
}

function money(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

async function writeAudit(
  tx: Prisma.TransactionClient,
  actor: { id: string; name: string; email: string },
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  afterData: Prisma.InputJsonValue,
  beforeData?: Prisma.InputJsonValue,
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

async function loadActor(tx: Prisma.TransactionClient, actorUserId: string) {
  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!actor || !actor.isActive) accountError("المستخدم المنفذ غير موجود أو غير نشط.", "CHART_ACCOUNT_ACTOR_INVALID", 403);
  return actor;
}

export interface ChartAccountListItem {
  id: string;
  code: string;
  name: string;
  type: keyof typeof CHART_ACCOUNT_TYPE_LABELS;
  normalSide: "DEBIT" | "CREDIT";
  parentId: string | null;
  parentName: string | null;
  isGroup: boolean;
  isSystem: boolean;
  isActive: boolean;
  description: string | null;
  childrenCount: number;
  systemMappingKey: SystemAccountKeyInput | null;
  openingDebit: string;
  openingCredit: string;
}

export interface OpeningBalanceSummary {
  id: string;
  effectiveDate: string;
  currencyCode: string | null;
  status: "DRAFT" | "FINALIZED";
  totalDebit: string;
  totalCredit: string;
  lineCount: number;
  finalizedAt: string | null;
}

export async function getChartOfAccountsSetup() {
  const prisma = getPrismaClient();
  const [accounts, mappings, openingSet, settings] = await Promise.all([
    prisma.chartAccount.findMany({
      orderBy: { code: "asc" },
      include: {
        parent: { select: { name: true } },
        _count: { select: { children: true } },
        systemMapping: { select: { key: true } },
        openingBalanceLines: {
          where: { openingBalanceSetId: OPENING_SET_ID },
          select: { debit: true, credit: true },
          take: 1,
        },
      },
    }),
    prisma.accountSystemMapping.findMany({
      include: { chartAccount: { select: { id: true, code: true, name: true, type: true, isGroup: true, isActive: true } } },
      orderBy: { key: "asc" },
    }),
    prisma.openingBalanceSet.findUnique({
      where: { id: OPENING_SET_ID },
      include: {
        lines: {
          include: { chartAccount: { select: { code: true, name: true, type: true } } },
          orderBy: { chartAccount: { code: "asc" } },
        },
      },
    }),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);

  const chartAccounts: ChartAccountListItem[] = accounts.map((account) => ({
    id: account.id,
    code: account.code,
    name: account.name,
    type: account.type,
    normalSide: account.normalSide,
    parentId: account.parentId,
    parentName: account.parent?.name ?? null,
    isGroup: account.isGroup,
    isSystem: account.isSystem,
    isActive: account.isActive,
    description: account.description,
    childrenCount: account._count.children,
    systemMappingKey: account.systemMapping?.key ?? null,
    openingDebit: account.openingBalanceLines[0]?.debit.toFixed(2) ?? "0.00",
    openingCredit: account.openingBalanceLines[0]?.credit.toFixed(2) ?? "0.00",
  })).sort((left, right) => {
    const leftCode = BigInt(left.code);
    const rightCode = BigInt(right.code);
    return leftCode < rightCode ? -1 : leftCode > rightCode ? 1 : 0;
  });

  let debitTotal = new Prisma.Decimal(0);
  let creditTotal = new Prisma.Decimal(0);
  for (const line of openingSet?.lines ?? []) {
    debitTotal = debitTotal.plus(line.debit);
    creditTotal = creditTotal.plus(line.credit);
  }

  const summary: OpeningBalanceSummary = {
    id: openingSet?.id ?? OPENING_SET_ID,
    effectiveDate: (openingSet?.effectiveDate ?? new Date()).toISOString(),
    currencyCode: openingSet?.status === "DRAFT" && (openingSet.lines.length === 0)
      ? settings?.currencyCode ?? openingSet.currencyCode ?? null
      : openingSet?.currencyCode ?? settings?.currencyCode ?? null,
    status: openingSet?.status ?? "DRAFT",
    totalDebit: money(debitTotal),
    totalCredit: money(creditTotal),
    lineCount: openingSet?.lines.length ?? 0,
    finalizedAt: openingSet?.finalizedAt?.toISOString() ?? null,
  };

  return {
    accounts: chartAccounts,
    mappings: mappings.map((mapping) => ({
      key: mapping.key,
      label: SYSTEM_ACCOUNT_LABELS[mapping.key],
      account: mapping.chartAccount,
    })),
    openingBalance: summary,
    openingLines: (openingSet?.lines ?? []).map((line) => ({
      chartAccountId: line.chartAccountId,
      code: line.chartAccount.code,
      name: line.chartAccount.name,
      type: line.chartAccount.type,
      debit: money(line.debit),
      credit: money(line.credit),
      note: line.note,
    })),
  };
}

export async function createChartAccount(input: CreateChartAccountInput, actorUserId: string) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      const actor = await loadActor(tx, actorUserId);
      if (input.parentId) {
        const parent = await tx.chartAccount.findUnique({
          where: { id: input.parentId },
          select: { id: true, type: true, isGroup: true, isActive: true },
        });
        if (!parent || !parent.isActive || !parent.isGroup || parent.type !== input.type) {
          accountError("الحساب الأب يجب أن يكون مجموعة نشطة من التصنيف نفسه.", "CHART_ACCOUNT_PARENT_INVALID", 400);
        }
      }
      const account = await tx.chartAccount.create({
        data: {
          code: input.code,
          name: input.name,
          type: input.type,
          normalSide: normalSideForType(input.type),
          parentId: input.parentId,
          isGroup: input.isGroup,
          description: input.description,
        },
      });
      await writeAudit(tx, actor, "CHART_ACCOUNT_CREATED", "CHART_ACCOUNT", account.id,
        `إنشاء حساب ${account.code} - ${account.name}.`,
        { code: account.code, name: account.name, type: account.type, parentId: account.parentId, isGroup: account.isGroup });
      return { id: account.id, code: account.code, name: account.name, type: account.type };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      accountError("كود الحساب مستخدم بالفعل.", "CHART_ACCOUNT_CODE_TAKEN", 409);
    }
    throw error;
  }
}

export async function updateChartAccount(accountId: string, input: UpdateChartAccountInput, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const existing = await tx.chartAccount.findUnique({
      where: { id: accountId },
      include: { systemMapping: true, children: { where: { isActive: true }, select: { id: true } } },
    });
    if (!existing) accountError("الحساب غير موجود.", "CHART_ACCOUNT_NOT_FOUND", 404);
    if (existing.isSystem && (input.isActive === false || input.name !== undefined || input.description !== undefined)) {
      accountError("حسابات النظام الأساسية محمية من التعديل والتعطيل.", "CHART_ACCOUNT_SYSTEM_PROTECTED", 409);
    }
    if (input.isActive === false) {
      if (existing.systemMapping) accountError("لا يمكن تعطيل حساب مرتبط بوظيفة أساسية في النظام.", "CHART_ACCOUNT_MAPPED", 409);
      const cashAccount = await tx.financeCashAccount.findUnique({ where: { chartAccountId: accountId }, select: { id: true } });
      if (cashAccount) accountError("لا يمكن تعطيل حساب مرتبط بالخزينة أو البنك. عطّل حساب الخزينة من صفحة الخزينة بعد تصفية رصيده.", "CHART_ACCOUNT_CASH_ACCOUNT_LINKED", 409);
      if (existing.children.length > 0) accountError("لا يمكن تعطيل مجموعة تحتوي على حسابات فرعية نشطة.", "CHART_ACCOUNT_HAS_ACTIVE_CHILDREN", 409);
      const openingLine = await tx.openingBalanceLine.findFirst({
        where: { openingBalanceSetId: OPENING_SET_ID, chartAccountId: accountId, OR: [{ debit: { gt: 0 } }, { credit: { gt: 0 } }] },
        select: { id: true },
      });
      if (openingLine) accountError("لا يمكن تعطيل حساب له رصيد افتتاحي.", "CHART_ACCOUNT_HAS_OPENING_BALANCE", 409);
    }
    const updated = await tx.chartAccount.update({ where: { id: accountId }, data: input });
    await writeAudit(tx, actor, "CHART_ACCOUNT_UPDATED", "CHART_ACCOUNT", accountId,
      `تحديث الحساب ${existing.code} - ${existing.name}.`,
      { name: updated.name, description: updated.description, isActive: updated.isActive },
      { name: existing.name, description: existing.description, isActive: existing.isActive });
    return { id: updated.id, code: updated.code, name: updated.name, isActive: updated.isActive };
  });
}

export async function updateSystemAccountMapping(key: SystemAccountKeyInput, chartAccountId: string, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const account = await tx.chartAccount.findUnique({ where: { id: chartAccountId } });
    if (!account || !account.isActive || account.isGroup || account.type !== EXPECTED_MAPPING_TYPES[key] || ((key === "CASH" || key === "BANK") && account.normalSide !== "DEBIT")) {
      accountError("اختر حسابًا نشطًا قابلًا للترحيل ومن التصنيف والطبيعة المحاسبية المناسبين.", "ACCOUNT_MAPPING_TARGET_INVALID", 400);
    }
    const existing = await tx.accountSystemMapping.findUnique({ where: { key }, include: { chartAccount: { select: { code: true, name: true } } } });
    if (key === "CASH" || key === "BANK") {
      const cashType = key;
      const defaultAccount = await tx.financeCashAccount.findFirst({ where: { type: cashType, isActive: true, isDefault: true }, select: { chartAccountId: true } });
      if (!defaultAccount || defaultAccount.chartAccountId !== chartAccountId) {
        accountError("يُدار ربط حساب الخزينة أو البنك الافتراضي من صفحة الخزينة والبنوك، وليس من ربط الحسابات العام.", "ACCOUNT_MAPPING_CASH_MANAGED_BY_CASH", 409);
      }
    }
    try {
      const mapping = await tx.accountSystemMapping.upsert({
        where: { key },
        create: { key, chartAccountId },
        update: { chartAccountId },
      });
      await writeAudit(tx, actor, "SYSTEM_ACCOUNT_MAPPING_UPDATED", "ACCOUNT_SYSTEM_MAPPING", key,
        `ربط وظيفة ${SYSTEM_ACCOUNT_LABELS[key]} بالحساب ${account.code} - ${account.name}.`,
        { key, chartAccountId, code: account.code, name: account.name },
        existing ? { key, chartAccountId: existing.chartAccountId, code: existing.chartAccount.code, name: existing.chartAccount.name } : undefined);
      return { key, chartAccountId: mapping.chartAccountId, code: account.code, name: account.name };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        accountError("هذا الحساب مرتبط بالفعل بوظيفة نظام أخرى.", "ACCOUNT_MAPPING_ALREADY_USED", 409);
      }
      throw error;
    }
  });
}

export async function updateOpeningBalanceLine(input: UpdateOpeningBalanceLineInput, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "OpeningBalanceSet" WHERE "id" = ${OPENING_SET_ID} FOR UPDATE`);
    const set = await tx.openingBalanceSet.findUnique({ where: { id: OPENING_SET_ID } });
    if (!set) accountError("إعداد الأرصدة الافتتاحية غير موجود. أعد تطبيق ترحيل دليل الحسابات.", "OPENING_BALANCE_SET_MISSING", 500);
    if (set.status !== "DRAFT") accountError("تم اعتماد الأرصدة الافتتاحية ولا يمكن تعديلها.", "OPENING_BALANCE_FINALIZED", 409);
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "StoreSettings" WHERE "id" = 'default' FOR SHARE`);
    const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
    const configuredCurrency = settings?.currencyCode ?? null;
    if (!configuredCurrency) accountError("حدد عملة النشاط من إعدادات النشاط قبل إدخال الأرصدة الافتتاحية.", "OPENING_BALANCE_CURRENCY_MISSING", 409);
    if (set.currencyCode && set.currencyCode !== configuredCurrency) {
      const existingLineCount = await tx.openingBalanceLine.count({ where: { openingBalanceSetId: OPENING_SET_ID } });
      if (existingLineCount > 0) {
        accountError("عملة الأرصدة الافتتاحية تختلف عن عملة النشاط الحالية. لا تغيّر العملة بعد إدخال الأرصدة.", "OPENING_BALANCE_CURRENCY_MISMATCH", 409);
      }
    }
    const account = await tx.chartAccount.findUnique({ where: { id: input.chartAccountId } });
    if (!account || !account.isActive || account.isGroup) accountError("الأرصدة الافتتاحية تُسجل على حسابات تفصيلية نشطة فقط.", "OPENING_BALANCE_ACCOUNT_INVALID", 400);

    const debit = new Prisma.Decimal(input.debit);
    const credit = new Prisma.Decimal(input.credit);
    if (debit.isNegative() || credit.isNegative() || (debit.greaterThan(0) && credit.greaterThan(0))) {
      accountError("سطر الرصيد الافتتاحي يجب أن يحتوي على مدين أو دائن فقط.", "OPENING_BALANCE_LINE_INVALID", 400);
    }
    if (debit.isZero() && credit.isZero()) {
      await tx.openingBalanceLine.deleteMany({ where: { openingBalanceSetId: OPENING_SET_ID, chartAccountId: account.id } });
    } else {
      await tx.openingBalanceLine.upsert({
        where: { openingBalanceSetId_chartAccountId: { openingBalanceSetId: OPENING_SET_ID, chartAccountId: account.id } },
        create: { openingBalanceSetId: OPENING_SET_ID, chartAccountId: account.id, debit, credit, note: input.note },
        update: { debit, credit, note: input.note },
      });
    }
    const totals = await tx.openingBalanceLine.aggregate({
      where: { openingBalanceSetId: OPENING_SET_ID },
      _sum: { debit: true, credit: true },
      _count: { _all: true },
    });
    const totalDebit = totals._sum.debit ?? new Prisma.Decimal(0);
    const totalCredit = totals._sum.credit ?? new Prisma.Decimal(0);
    await tx.openingBalanceSet.update({ where: { id: OPENING_SET_ID }, data: { totalDebit, totalCredit, currencyCode: configuredCurrency } });
    await writeAudit(tx, actor, "OPENING_BALANCE_LINE_UPDATED", "OPENING_BALANCE", OPENING_SET_ID,
      `تحديث الرصيد الافتتاحي للحساب ${account.code} - ${account.name}.`,
      { chartAccountId: account.id, debit: money(debit), credit: money(credit), totalDebit: money(totalDebit), totalCredit: money(totalCredit) });
    return { totalDebit: money(totalDebit), totalCredit: money(totalCredit), lineCount: totals._count._all };
  });
}

export async function updateOpeningBalanceEffectiveDate(effectiveDate: string, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "OpeningBalanceSet" WHERE "id" = ${OPENING_SET_ID} FOR UPDATE`);
    const set = await tx.openingBalanceSet.findUnique({ where: { id: OPENING_SET_ID } });
    if (!set) accountError("إعداد الأرصدة الافتتاحية غير موجود.", "OPENING_BALANCE_SET_MISSING", 500);
    if (set.status !== "DRAFT") accountError("لا يمكن تغيير تاريخ الأرصدة بعد اعتمادها.", "OPENING_BALANCE_FINALIZED", 409);
    const date = new Date(`${effectiveDate}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== effectiveDate) {
      accountError("تاريخ الأرصدة الافتتاحية غير صحيح.", "OPENING_BALANCE_DATE_INVALID", 400);
    }
    const updated = await tx.openingBalanceSet.update({ where: { id: OPENING_SET_ID }, data: { effectiveDate: date } });
    await writeAudit(tx, actor, "OPENING_BALANCE_DATE_UPDATED", "OPENING_BALANCE", OPENING_SET_ID,
      "تحديث تاريخ سريان الأرصدة الافتتاحية.",
      { effectiveDate: updated.effectiveDate.toISOString() },
      { effectiveDate: set.effectiveDate.toISOString() });
    return { effectiveDate: updated.effectiveDate.toISOString() };
  });
}

export async function finalizeOpeningBalances(actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "OpeningBalanceSet" WHERE "id" = ${OPENING_SET_ID} FOR UPDATE`);
    const set = await tx.openingBalanceSet.findUnique({ where: { id: OPENING_SET_ID }, include: { lines: true } });
    if (!set) accountError("إعداد الأرصدة الافتتاحية غير موجود.", "OPENING_BALANCE_SET_MISSING", 500);
    if (set.status === "FINALIZED") accountError("تم اعتماد الأرصدة الافتتاحية بالفعل.", "OPENING_BALANCE_ALREADY_FINALIZED", 409);
    if (set.lines.length === 0) accountError("أدخل الأرصدة الافتتاحية قبل الاعتماد.", "OPENING_BALANCE_EMPTY", 400);
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "StoreSettings" WHERE "id" = 'default' FOR SHARE`);
    const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
    if (!set.currencyCode || !settings?.currencyCode) accountError("عملة الأرصدة الافتتاحية غير محددة. راجع إعدادات النشاط أولًا.", "OPENING_BALANCE_CURRENCY_MISSING", 409);
    if (set.currencyCode !== settings.currencyCode) accountError("عملة الأرصدة الافتتاحية لا تطابق عملة النشاط الحالية.", "OPENING_BALANCE_CURRENCY_MISMATCH", 409);

    let debit = new Prisma.Decimal(0);
    let credit = new Prisma.Decimal(0);
    for (const line of set.lines) {
      debit = debit.plus(line.debit);
      credit = credit.plus(line.credit);
    }
    if (debit.isZero() || !debit.equals(credit)) {
      accountError("لا يمكن اعتماد الأرصدة الافتتاحية قبل تساوي إجمالي المدين والدائن.", "OPENING_BALANCE_NOT_BALANCED", 409);
    }
    const finalizedAt = new Date();
    const updated = await tx.openingBalanceSet.update({
      where: { id: OPENING_SET_ID },
      data: { status: "FINALIZED", totalDebit: debit, totalCredit: credit, finalizedAt, finalizedByUserId: actor.id },
    });
    await postOpeningBalancesJournalTx(tx, actor, {
      sourceId: set.id,
      entryDate: set.effectiveDate,
      currencyCode: set.currencyCode,
      lines: set.lines.map((line) => ({
        chartAccountId: line.chartAccountId,
        debit: line.debit,
        credit: line.credit,
        description: line.note,
      })),
    });
    await writeAudit(tx, actor, "OPENING_BALANCES_FINALIZED", "OPENING_BALANCE", OPENING_SET_ID,
      "اعتماد الأرصدة الافتتاحية بعد التحقق من توازن المدين والدائن.",
      { status: updated.status, effectiveDate: updated.effectiveDate.toISOString(), totalDebit: money(debit), totalCredit: money(credit) });
    return { status: updated.status, totalDebit: money(debit), totalCredit: money(credit), finalizedAt: finalizedAt.toISOString() };
  });
}
