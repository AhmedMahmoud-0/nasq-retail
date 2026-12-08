import "server-only";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { JournalEntryDraftInput } from "./journal-entry-validation";

type Actor = { id: string; name: string; email: string; isActive?: boolean };
type SystemPostingSource = "OPENING_BALANCE" | "PURCHASE_INVOICE" | "PURCHASE_RECEIPT" | "PURCHASE_PAYMENT" | "CASH_MOVEMENT" | "EXPENSE" | "REVERSAL" | "POS_SALE";
type SystemAccountKey = "INVENTORY" | "INVENTORY_TRANSIT" | "SUPPLIERS";
type PostingLine = {
  chartAccountId: string;
  debit: string | Prisma.Decimal;
  credit: string | Prisma.Decimal;
  description?: string | null;
};

const ENTRY_INCLUDE = {
  lines: { orderBy: { lineOrder: "asc" } },
  createdBy: { select: { id: true, name: true } },
  postedBy: { select: { id: true, name: true } },
  reversedBy: { select: { id: true, name: true } },
  reversalOf: { select: { id: true, number: true } },
  reversalEntry: { select: { id: true, number: true } },
} satisfies Prisma.JournalEntryInclude;

type JournalEntryRecord = Prisma.JournalEntryGetPayload<{ include: typeof ENTRY_INCLUDE }>;

function journalError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function decimal(value: string | Prisma.Decimal): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

function money(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

function totals(lines: Array<{ debit: string | Prisma.Decimal; credit: string | Prisma.Decimal }>): {
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
} {
  const result = { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
  for (const line of lines) {
    result.debit = result.debit.plus(decimal(line.debit));
    result.credit = result.credit.plus(decimal(line.credit));
  }
  return result;
}

async function loadActor(tx: Prisma.TransactionClient, actorUserId: string): Promise<Actor> {
  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!actor || !actor.isActive) journalError("المستخدم المنفذ غير موجود أو غير نشط.", "JOURNAL_ACTOR_INVALID", 403);
  return actor;
}

async function getCurrentCurrency(tx: Prisma.TransactionClient): Promise<string> {
  await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "StoreSettings" WHERE "id" = 'default' FOR SHARE`);
  const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
  if (!settings?.currencyCode) journalError("عملة النشاط غير محددة. حدّد العملة من إعدادات النشاط أولًا.", "JOURNAL_CURRENCY_MISSING", 409);
  return settings.currencyCode;
}

async function nextJournalNumber(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ value: bigint }>>(Prisma.sql`
    SELECT nextval('"JournalEntry_number_seq"') AS value
  `);
  const value = rows[0]?.value;
  if (value === undefined) journalError("تعذر توليد رقم القيد.", "JOURNAL_NUMBER_UNAVAILABLE", 500);
  return `JE-${String(value).padStart(8, "0")}`;
}

async function writeAudit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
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
      entityType: "JOURNAL_ENTRY",
      entityId,
      summary,
      beforeData,
      afterData,
    },
  });
}

async function prepareLines(
  tx: Prisma.TransactionClient,
  lines: PostingLine[],
  allowInactiveAccounts = false,
  forbidCashAccounts = false,
) {
  if (lines.length < 2 || lines.length > 100) journalError("يجب أن يحتوي القيد على سطرين على الأقل وبحد أقصى 100 سطر.", "JOURNAL_LINE_COUNT_INVALID", 400);

  for (const [index, line] of lines.entries()) {
    const debit = decimal(line.debit);
    const credit = decimal(line.credit);
    const hasDebit = debit.greaterThan(0);
    const hasCredit = credit.greaterThan(0);
    if (debit.isNegative() || credit.isNegative() || hasDebit === hasCredit) {
      journalError(`السطر ${index + 1} يجب أن يحتوي على مدين أو دائن موجب واحد فقط.`, "JOURNAL_LINE_AMOUNT_INVALID", 400);
    }
  }

  const accountIds = [...new Set(lines.map((line) => line.chartAccountId))];
  const accounts = await tx.chartAccount.findMany({
    where: {
      id: { in: accountIds },
      isGroup: false,
      ...(allowInactiveAccounts ? {} : { isActive: true }),
    },
    select: { id: true, code: true, name: true },
  });
  const accountMap = new Map(accounts.map((account) => [account.id, account]));
  if (accountMap.size !== accountIds.length) {
    journalError("يحتوي القيد على حساب غير موجود أو غير نشط أو غير قابل للترحيل.", "JOURNAL_ACCOUNT_UNAVAILABLE", 409);
  }
  if (forbidCashAccounts) {
    const cashAccount = await tx.financeCashAccount.findFirst({
      where: { chartAccountId: { in: accountIds } },
      select: { name: true },
    });
    if (cashAccount) {
      journalError(`حركات ${cashAccount.name} تُسجل من شاشة المقبوضات والمدفوعات حتى يبقى سجل الخزينة مطابقًا للقيود.`, "JOURNAL_CASH_ACCOUNT_REQUIRES_MOVEMENT", 409);
    }
  }

  return lines.map((line, index) => {
    const account = accountMap.get(line.chartAccountId);
    if (!account) journalError("أحد حسابات القيد غير متاح.", "JOURNAL_ACCOUNT_UNAVAILABLE", 409);
    return {
      chartAccountId: account.id,
      lineOrder: index + 1,
      accountCodeSnapshot: account.code,
      accountNameSnapshot: account.name,
      debit: decimal(line.debit),
      credit: decimal(line.credit),
      description: line.description ?? null,
    };
  });
}

function entryDto(entry: JournalEntryRecord) {
  return {
    id: entry.id,
    number: entry.number,
    entryDate: entry.entryDate.toISOString(),
    description: entry.description,
    reference: entry.reference,
    status: entry.status,
    sourceType: entry.sourceType,
    sourceId: entry.sourceId,
    currencyCode: entry.currencyCode,
    totalDebit: money(entry.totalDebit),
    totalCredit: money(entry.totalCredit),
    createdBy: entry.createdBy,
    postedBy: entry.postedBy,
    postedAt: entry.postedAt?.toISOString() ?? null,
    reversedBy: entry.reversedBy,
    reversedAt: entry.reversedAt?.toISOString() ?? null,
    reversalOf: entry.reversalOf,
    reversalEntry: entry.reversalEntry,
    createdAt: entry.createdAt.toISOString(),
    lines: entry.lines.map((line) => ({
      id: line.id,
      lineOrder: line.lineOrder,
      chartAccountId: line.chartAccountId,
      accountCode: line.accountCodeSnapshot,
      accountName: line.accountNameSnapshot,
      debit: money(line.debit),
      credit: money(line.credit),
      description: line.description,
    })),
  };
}

async function getSystemAccount(tx: Prisma.TransactionClient, key: SystemAccountKey) {
  const mapping = await tx.accountSystemMapping.findUnique({
    where: { key },
    include: { chartAccount: { select: { id: true, code: true, name: true, isActive: true, isGroup: true } } },
  });
  if (!mapping || !mapping.chartAccount.isActive || mapping.chartAccount.isGroup) {
    journalError(`لم يتم إعداد ربط حساب النظام: ${key}. راجع دليل الحسابات.`, "JOURNAL_SYSTEM_ACCOUNT_MISSING", 409);
  }
  return mapping.chartAccount;
}

export async function createPostedJournalEntryTx(
  tx: Prisma.TransactionClient,
  actor: Actor,
  input: {
    entryDate: Date;
    description: string;
    reference?: string | null;
    sourceType: SystemPostingSource;
    sourceId: string;
    currencyCode?: string;
    reversalOfId?: string | null;
    lines: PostingLine[];
    allowInactiveAccounts?: boolean;
  },
) {
  if (!input.sourceId.trim()) journalError("مرجع مصدر القيد مطلوب.", "JOURNAL_SOURCE_ID_REQUIRED", 400);
  const existing = await tx.journalEntry.findUnique({
    where: { sourceType_sourceId: { sourceType: input.sourceType, sourceId: input.sourceId } },
    select: { id: true, number: true },
  });
  if (existing) journalError(`تم ترحيل هذا المصدر مسبقًا بالقيد ${existing.number}.`, "JOURNAL_SOURCE_ALREADY_POSTED", 409);

  const configuredCurrency = input.sourceType === "REVERSAL" ? null : await getCurrentCurrency(tx);
  const currencyCode = input.currencyCode ?? configuredCurrency;
  if (!currencyCode) journalError("عملة القيد غير محددة.", "JOURNAL_CURRENCY_MISSING", 409);
  if (input.sourceType !== "REVERSAL" && currencyCode !== configuredCurrency) {
    journalError("عملة القيد لا تطابق عملة النشاط الحالية.", "JOURNAL_CURRENCY_MISMATCH", 409);
  }
  const lineRecords = await prepareLines(tx, input.lines, input.allowInactiveAccounts ?? false);
  const total = totals(input.lines);
  if (total.debit.isZero() || !total.debit.equals(total.credit)) {
    journalError("لا يمكن ترحيل القيد قبل تساوي إجمالي المدين والدائن وأن يكون الإجمالي أكبر من صفر.", "JOURNAL_ENTRY_NOT_BALANCED", 409);
  }
  const number = await nextJournalNumber(tx);
  const postedAt = new Date();
  const created = await tx.journalEntry.create({
    data: {
      number,
      entryDate: input.entryDate,
      description: input.description,
      reference: input.reference ?? null,
      status: "POSTED",
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      currencyCode,
      totalDebit: total.debit,
      totalCredit: total.credit,
      createdByUserId: actor.id,
      postedByUserId: actor.id,
      postedAt,
      reversalOfId: input.reversalOfId ?? null,
      lines: { create: lineRecords },
    },
    include: ENTRY_INCLUDE,
  });
  await writeAudit(tx, actor, "JOURNAL_ENTRY_POSTED", created.id,
    `ترحيل القيد ${created.number} من مصدر ${input.sourceType}.`,
    { number, sourceType: input.sourceType, sourceId: input.sourceId, totalDebit: money(total.debit), totalCredit: money(total.credit), currencyCode });
  return created;
}

export async function postOpeningBalancesJournalTx(
  tx: Prisma.TransactionClient,
  actor: Actor,
  input: { sourceId: string; entryDate: Date; currencyCode: string; lines: PostingLine[] },
) {
  return createPostedJournalEntryTx(tx, actor, {
    sourceType: "OPENING_BALANCE",
    sourceId: input.sourceId,
    entryDate: input.entryDate,
    description: "ترحيل الأرصدة الافتتاحية المعتمدة.",
    reference: "OPENING-BALANCE",
    currencyCode: input.currencyCode,
    lines: input.lines,
  });
}

export async function postPurchaseInvoiceJournalTx(
  tx: Prisma.TransactionClient,
  actor: Actor,
  input: { id: string; number: string; invoiceDate: Date; currencyCode: string; total: Prisma.Decimal },
) {
  if (input.total.isZero()) return null;
  const transit = await getSystemAccount(tx, "INVENTORY_TRANSIT");
  const suppliers = await getSystemAccount(tx, "SUPPLIERS");
  return createPostedJournalEntryTx(tx, actor, {
    sourceType: "PURCHASE_INVOICE",
    sourceId: input.id,
    entryDate: input.invoiceDate,
    description: `إثبات فاتورة الشراء ${input.number} كمخزون بالطريق والتزام للمورد.`,
    reference: input.number,
    currencyCode: input.currencyCode,
    lines: [
      { chartAccountId: transit.id, debit: input.total, credit: "0.00", description: "مخزون بالطريق" },
      { chartAccountId: suppliers.id, debit: "0.00", credit: input.total, description: "حساب المورد" },
    ],
  });
}

export async function postPurchaseReceiptJournalTx(
  tx: Prisma.TransactionClient,
  actor: Actor,
  input: { id: string; number: string; invoiceNumber: string; currencyCode: string; receivedAt: Date; totalCost: Prisma.Decimal },
) {
  if (input.totalCost.isZero()) return null;
  const inventory = await getSystemAccount(tx, "INVENTORY");
  const transit = await getSystemAccount(tx, "INVENTORY_TRANSIT");
  return createPostedJournalEntryTx(tx, actor, {
    sourceType: "PURCHASE_RECEIPT",
    sourceId: input.id,
    entryDate: input.receivedAt,
    description: `تحويل تكلفة استلام ${input.number} من المخزون بالطريق إلى المخزون الفعلي.`,
    reference: input.invoiceNumber,
    currencyCode: input.currencyCode,
    lines: [
      { chartAccountId: inventory.id, debit: input.totalCost, credit: "0.00", description: "المخزون المستلم" },
      { chartAccountId: transit.id, debit: "0.00", credit: input.totalCost, description: "تخفيض المخزون بالطريق" },
    ],
  });
}

export async function getJournalEntries(search = "") {
  const normalized = search.trim().slice(0, 100);
  const entries = await getPrismaClient().journalEntry.findMany({
    where: normalized ? {
      OR: [
        { number: { contains: normalized, mode: "insensitive" } },
        { description: { contains: normalized, mode: "insensitive" } },
        { reference: { contains: normalized, mode: "insensitive" } },
      ],
    } : undefined,
    orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
    take: 150,
    include: ENTRY_INCLUDE,
  });
  return entries.map(entryDto);
}

export async function getJournalEntrySetup() {
  const prisma = getPrismaClient();
  const [entries, accounts, settings] = await Promise.all([
    getJournalEntries(),
    prisma.chartAccount.findMany({
      where: { isActive: true, isGroup: false },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, type: true, normalSide: true },
    }),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);
  return { entries, accounts, currencyCode: settings?.currencyCode ?? null };
}

export async function createJournalEntryDraft(input: JournalEntryDraftInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const actor = await loadActor(tx, actorUserId);
    const currencyCode = await getCurrentCurrency(tx);
    const lineRecords = await prepareLines(tx, input.lines, false, true);
    const total = totals(input.lines);
    const number = await nextJournalNumber(tx);
    const entry = await tx.journalEntry.create({
      data: {
        number,
        entryDate: new Date(input.entryDate),
        description: input.description,
        reference: input.reference,
        status: "DRAFT",
        sourceType: "MANUAL",
        currencyCode,
        totalDebit: total.debit,
        totalCredit: total.credit,
        createdByUserId: actor.id,
        lines: { create: lineRecords },
      },
      include: ENTRY_INCLUDE,
    });
    await writeAudit(tx, actor, "JOURNAL_ENTRY_DRAFT_CREATED", entry.id,
      `إنشاء مسودة القيد ${entry.number}.`,
      { number, totalDebit: money(total.debit), totalCredit: money(total.credit), lineCount: lineRecords.length });
    return entryDto(entry);
  });
}

export async function updateJournalEntryDraft(entryId: string, input: JournalEntryDraftInput, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "JournalEntry" WHERE "id" = ${entryId} FOR UPDATE`);
    const existing = await tx.journalEntry.findUnique({ where: { id: entryId }, include: { lines: true } });
    if (!existing) journalError("القيد غير موجود.", "JOURNAL_ENTRY_NOT_FOUND", 404);
    if (existing.status !== "DRAFT" || existing.sourceType !== "MANUAL") journalError("يمكن تعديل مسودات القيود اليدوية فقط.", "JOURNAL_ENTRY_NOT_EDITABLE", 409);
    const actor = await loadActor(tx, actorUserId);
    const currencyCode = await getCurrentCurrency(tx);
    if (currencyCode !== existing.currencyCode) journalError("عملة النشاط تغيرت بعد إنشاء المسودة. لا يمكن ترحيلها بهذه العملة.", "JOURNAL_CURRENCY_MISMATCH", 409);
    const lineRecords = await prepareLines(tx, input.lines, false, true);
    const total = totals(input.lines);
    await tx.journalEntryLine.deleteMany({ where: { journalEntryId: entryId } });
    await tx.journalEntry.update({
      where: { id: entryId },
      data: {
        entryDate: new Date(input.entryDate),
        description: input.description,
        reference: input.reference,
        totalDebit: total.debit,
        totalCredit: total.credit,
      },
    });
    await tx.journalEntryLine.createMany({ data: lineRecords.map((line) => ({ ...line, journalEntryId: entryId })) });
    const updated = await tx.journalEntry.findUniqueOrThrow({ where: { id: entryId }, include: ENTRY_INCLUDE });
    await writeAudit(tx, actor, "JOURNAL_ENTRY_DRAFT_UPDATED", entryId,
      `تعديل مسودة القيد ${updated.number}.`,
      { totalDebit: money(total.debit), totalCredit: money(total.credit), lineCount: lineRecords.length },
      { totalDebit: money(existing.totalDebit), totalCredit: money(existing.totalCredit), lineCount: existing.lines.length });
    return entryDto(updated);
  });
}

export async function postJournalEntry(entryId: string, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "JournalEntry" WHERE "id" = ${entryId} FOR UPDATE`);
    const entry = await tx.journalEntry.findUnique({ where: { id: entryId }, include: { lines: { orderBy: { lineOrder: "asc" } } } });
    if (!entry) journalError("القيد غير موجود.", "JOURNAL_ENTRY_NOT_FOUND", 404);
    if (entry.status !== "DRAFT" || entry.sourceType !== "MANUAL") journalError("يمكن ترحيل مسودات القيود اليدوية فقط.", "JOURNAL_ENTRY_NOT_POSTABLE", 409);
    const actor = await loadActor(tx, actorUserId);
    const currencyCode = await getCurrentCurrency(tx);
    if (currencyCode !== entry.currencyCode) journalError("عملة النشاط تغيرت بعد إنشاء المسودة. حدّث القيد قبل الترحيل.", "JOURNAL_CURRENCY_MISMATCH", 409);
    const total = totals(entry.lines);
    if (entry.lines.length < 2 || total.debit.isZero() || !total.debit.equals(total.credit)) {
      journalError("لا يمكن ترحيل القيد قبل تساوي إجمالي المدين والدائن وأن يكون الإجمالي أكبر من صفر.", "JOURNAL_ENTRY_NOT_BALANCED", 409);
    }
    const snapshots = await prepareLines(tx, entry.lines.map((line) => ({
      chartAccountId: line.chartAccountId,
      debit: line.debit,
      credit: line.credit,
      description: line.description,
    })), false, true);
    for (const line of snapshots) {
      await tx.journalEntryLine.updateMany({
        where: { journalEntryId: entry.id, lineOrder: line.lineOrder },
        data: { accountCodeSnapshot: line.accountCodeSnapshot, accountNameSnapshot: line.accountNameSnapshot },
      });
    }
    const postedAt = new Date();
    await tx.journalEntry.update({
      where: { id: entry.id },
      data: { status: "POSTED", postedAt, postedByUserId: actor.id, totalDebit: total.debit, totalCredit: total.credit },
    });
    const updated = await tx.journalEntry.findUniqueOrThrow({ where: { id: entry.id }, include: ENTRY_INCLUDE });
    await writeAudit(tx, actor, "JOURNAL_ENTRY_POSTED", entry.id,
      `ترحيل القيد ${entry.number}.`,
      { number: entry.number, totalDebit: money(total.debit), totalCredit: money(total.credit), currencyCode });
    return entryDto(updated);
  });
}

export async function reverseJournalEntry(entryId: string, reason: string, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "JournalEntry" WHERE "id" = ${entryId} FOR UPDATE`);
    const entry = await tx.journalEntry.findUnique({
      where: { id: entryId },
      include: { lines: { orderBy: { lineOrder: "asc" } }, reversalEntry: { select: { id: true, number: true } } },
    });
    if (!entry) journalError("القيد غير موجود.", "JOURNAL_ENTRY_NOT_FOUND", 404);
    if (entry.status !== "POSTED" || entry.sourceType !== "MANUAL" || entry.reversalEntry) {
      journalError(
        "يمكن عكس القيود اليدوية المرحّلة فقط. صحّح المعاملات الآلية من مستنداتها المصدرية أو بقيد تسوية مستقل.",
        "JOURNAL_ENTRY_NOT_REVERSIBLE",
        409,
      );
    }
    const cashAccountLine = await tx.financeCashAccount.findFirst({
      where: { chartAccountId: { in: entry.lines.map((line) => line.chartAccountId) } },
      select: { name: true },
    });
    if (cashAccountLine) {
      journalError(`حركات ${cashAccountLine.name} يجب تصحيحها من سجل المقبوضات والمدفوعات حتى يبقى رصيد الخزينة مطابقًا.`, "JOURNAL_CASH_ACCOUNT_REQUIRES_MOVEMENT", 409);
    }
    const actor = await loadActor(tx, actorUserId);
    const reversal = await createPostedJournalEntryTx(tx, actor, {
      sourceType: "REVERSAL",
      sourceId: entry.id,
      reversalOfId: entry.id,
      entryDate: new Date(),
      description: `قيد عكسي للقيد ${entry.number}: ${reason}`,
      reference: entry.number,
      currencyCode: entry.currencyCode,
      allowInactiveAccounts: true,
      lines: entry.lines.map((line) => ({
        chartAccountId: line.chartAccountId,
        debit: line.credit,
        credit: line.debit,
        description: line.description,
      })),
    });
    const reversedAt = new Date();
    await tx.journalEntry.update({
      where: { id: entry.id },
      data: { status: "REVERSED", reversedAt, reversedByUserId: actor.id },
    });
    await writeAudit(tx, actor, "JOURNAL_ENTRY_REVERSED", entry.id,
      `عكس القيد ${entry.number} بالقيد ${reversal.number}.`,
      { status: "REVERSED", reversalEntryId: reversal.id, reversalNumber: reversal.number, reason },
      { status: "POSTED" });
    return { original: (await tx.journalEntry.findUniqueOrThrow({ where: { id: entry.id }, include: ENTRY_INCLUDE })).number, reversal: entryDto(reversal) };
  });
}
