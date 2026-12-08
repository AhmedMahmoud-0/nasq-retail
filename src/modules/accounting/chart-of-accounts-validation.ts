import { AppError } from "@/server/errors/app-error";

export const CHART_ACCOUNT_TYPES = ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"] as const;
export type ChartAccountTypeInput = (typeof CHART_ACCOUNT_TYPES)[number];
export const SYSTEM_ACCOUNT_KEYS = ["CASH", "BANK", "INVENTORY", "INVENTORY_TRANSIT", "SALES", "SUPPLIERS"] as const;
export type SystemAccountKeyInput = (typeof SYSTEM_ACCOUNT_KEYS)[number];

export interface CreateChartAccountInput {
  code: string;
  name: string;
  type: ChartAccountTypeInput;
  parentId: string | null;
  isGroup: boolean;
  description: string | null;
}

export interface UpdateChartAccountInput {
  name?: string;
  description?: string | null;
  isActive?: boolean;
}

export interface UpdateOpeningBalanceLineInput {
  chartAccountId: string;
  debit: string;
  credit: string;
  note: string | null;
}

function reject(message: string): never {
  throw new AppError(message, { code: "CHART_OF_ACCOUNTS_VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== "string") return reject(`${label} غير صحيح.`);
  const text = value.trim();
  if (text.length < min || text.length > max) return reject(`${label} يجب أن يكون بين ${min} و${max} حرفًا.`);
  return text;
}

function parseOptionalText(value: unknown, label: string, max: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return reject(`${label} غير صحيح.`);
  const text = value.trim();
  if (text.length > max) return reject(`${label} يجب ألا يتجاوز ${max} حرفًا.`);
  return text || null;
}

function parseBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") return reject(`${label} غير صحيحة.`);
  return value;
}

function parseMoney(value: unknown, label: string): string {
  const raw = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(raw)) return reject(`${label} يجب أن يكون مبلغًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.`);
  const [whole, fraction = ""] = raw.split(".");
  return `${whole.replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

function rejectUnknownKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  const allowedSet = new Set(allowed);
  if (Object.keys(value).some((key) => !allowedSet.has(key))) return reject("يحتوي الطلب على حقول غير مسموح بها.");
}

export function parseCreateChartAccountInput(value: unknown): CreateChartAccountInput {
  if (!isRecord(value)) return reject("بيانات الحساب غير صحيحة.");
  rejectUnknownKeys(value, ["code", "name", "type", "parentId", "isGroup", "description"]);
  const code = parseText(value.code, "كود الحساب", 3, 12);
  if (!/^\d{3,12}$/.test(code)) return reject("كود الحساب يجب أن يتكون من 3 إلى 12 رقمًا.");
  if (typeof value.type !== "string" || !CHART_ACCOUNT_TYPES.includes(value.type as ChartAccountTypeInput)) {
    return reject("تصنيف الحساب غير صحيح.");
  }
  if (value.parentId !== null && value.parentId !== undefined && (typeof value.parentId !== "string" || value.parentId.trim().length === 0 || value.parentId.length > 128)) {
    return reject("الحساب الأب غير صحيح.");
  }
  return {
    code,
    name: parseText(value.name, "اسم الحساب", 2, 120),
    type: value.type as ChartAccountTypeInput,
    parentId: typeof value.parentId === "string" ? value.parentId.trim() : null,
    isGroup: parseBoolean(value.isGroup, "نوع الحساب"),
    description: parseOptionalText(value.description, "الوصف", 500),
  };
}

export function parseUpdateChartAccountInput(value: unknown): UpdateChartAccountInput {
  if (!isRecord(value)) return reject("بيانات تعديل الحساب غير صحيحة.");
  rejectUnknownKeys(value, ["name", "description", "isActive"]);
  if (Object.keys(value).length === 0) return reject("لم يتم إرسال بيانات لتعديل الحساب.");
  const result: UpdateChartAccountInput = {};
  if ("name" in value) result.name = parseText(value.name, "اسم الحساب", 2, 120);
  if ("description" in value) result.description = parseOptionalText(value.description, "الوصف", 500);
  if ("isActive" in value) result.isActive = parseBoolean(value.isActive, "حالة الحساب");
  return result;
}

export function parseSystemAccountKey(value: string): SystemAccountKeyInput {
  if (!SYSTEM_ACCOUNT_KEYS.includes(value as SystemAccountKeyInput)) return reject("نوع ربط الحساب غير معروف.");
  return value as SystemAccountKeyInput;
}

export function parseUpdateOpeningBalanceLineInput(value: unknown): UpdateOpeningBalanceLineInput {
  if (!isRecord(value)) return reject("بيانات الرصيد الافتتاحي غير صحيحة.");
  rejectUnknownKeys(value, ["chartAccountId", "debit", "credit", "note"]);
  const chartAccountId = parseText(value.chartAccountId, "الحساب", 1, 128);
  const debit = parseMoney(value.debit, "مدين");
  const credit = parseMoney(value.credit, "دائن");
  if (debit !== "0.00" && credit !== "0.00") return reject("لا يمكن تسجيل مدين ودائن في السطر نفسه.");
  return {
    chartAccountId,
    debit,
    credit,
    note: parseOptionalText(value.note, "الملاحظة", 500),
  };
}


export function parseSystemAccountMappingInput(value: unknown): { chartAccountId: string } {
  if (!isRecord(value)) return reject("بيانات ربط الحساب غير صحيحة.");
  rejectUnknownKeys(value, ["chartAccountId"]);
  return { chartAccountId: parseText(value.chartAccountId, "الحساب", 1, 128) };
}


export function parseOpeningBalanceDateInput(value: unknown): { effectiveDate: string } {
  if (!isRecord(value)) return reject("بيانات تاريخ الأرصدة الافتتاحية غير صحيحة.");
  rejectUnknownKeys(value, ["effectiveDate"]);
  if (typeof value.effectiveDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.effectiveDate)) {
    return reject("تاريخ الأرصدة الافتتاحية غير صحيح.");
  }
  const parsed = new Date(`${value.effectiveDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.effectiveDate) {
    return reject("تاريخ الأرصدة الافتتاحية غير صحيح.");
  }
  return { effectiveDate: value.effectiveDate };
}
