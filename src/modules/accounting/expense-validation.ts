import { AppError } from "@/server/errors/app-error";

function invalid(message: string): never {
  throw new AppError(message, { code: "EXPENSE_VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
}

function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(`${label} غير صالحة.`);
  return value as Record<string, unknown>;
}

function ensureKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  const allowedSet = new Set(allowed);
  const unexpected = Object.keys(value).find((key) => !allowedSet.has(key));
  if (unexpected) invalid(`الحقل ${unexpected} غير مسموح به.`);
}

function text(value: unknown, label: string, max: number, optional = false): string | null {
  if (value === undefined || value === null || value === "") {
    if (optional) return null;
    invalid(`${label} مطلوب.`);
  }
  if (typeof value !== "string") invalid(`${label} غير صالح.`);
  const normalized = value.trim();
  if (!normalized && optional) return null;
  if (!normalized || normalized.length > max) invalid(`${label} يجب ألا يتجاوز ${max} حرفًا.`);
  return normalized;
}

function code(value: unknown, label: string, max = 24) {
  const normalized = (text(value, label, max) as string).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(normalized)) {
    invalid(`${label} يجب أن يحتوي على أحرف إنجليزية كبيرة وأرقام وشرطة فقط.`);
  }
  return normalized;
}

function amount(value: unknown) {
  const normalized = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof normalized !== "string" || !/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) {
    invalid("المبلغ يجب أن يكون أكبر من صفر وبحد أقصى منزلتين عشريتين.");
  }
  const [wholePart, fractionalPart = ""] = normalized.split(".");
  const whole = wholePart.replace(/^0+(?=\d)/, "");
  const fraction = fractionalPart.padEnd(2, "0");
  const minorUnits = BigInt(whole) * BigInt(100) + BigInt(fraction);
  if (minorUnits <= BigInt(0)) invalid("المبلغ يجب أن يكون أكبر من صفر وبحد أقصى منزلتين عشريتين.");
  return `${whole}.${fraction}`;
}

function date(value: unknown) {
  const raw = text(value, "تاريخ المصروف", 40) as string;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) invalid("تاريخ المصروف غير صالح.");
  return parsed.toISOString();
}

export interface CreateExpenseCategoryInput {
  code: string;
  name: string;
  chartAccountId: string;
}

export function parseCreateExpenseCategoryInput(value: unknown): CreateExpenseCategoryInput {
  const input = objectValue(value, "بيانات تصنيف المصروف");
  ensureKeys(input, ["code", "name", "chartAccountId"]);
  return {
    code: code(input.code, "كود التصنيف"),
    name: text(input.name, "اسم التصنيف", 120) as string,
    chartAccountId: text(input.chartAccountId, "حساب المصروف", 128) as string,
  };
}

export interface UpdateExpenseCategoryInput {
  name?: string;
  isActive?: boolean;
}

export function parseUpdateExpenseCategoryInput(value: unknown): UpdateExpenseCategoryInput {
  const input = objectValue(value, "بيانات تحديث تصنيف المصروف");
  ensureKeys(input, ["name", "isActive"]);
  const result: UpdateExpenseCategoryInput = {};
  if (input.name !== undefined) result.name = text(input.name, "اسم التصنيف", 120) as string;
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== "boolean") invalid("حالة التصنيف غير صالحة.");
    result.isActive = input.isActive;
  }
  if (!Object.keys(result).length) invalid("لا توجد بيانات لتحديثها.");
  return result;
}

export interface CreateExpenseInput {
  categoryId: string;
  financeCashAccountId: string;
  paymentMethodId: string;
  amount: string;
  occurredAt: string;
  reference: string | null;
  notes: string | null;
}

export function parseCreateExpenseInput(value: unknown): CreateExpenseInput {
  const input = objectValue(value, "بيانات المصروف");
  ensureKeys(input, ["categoryId", "financeCashAccountId", "paymentMethodId", "amount", "occurredAt", "reference", "notes"]);
  return {
    categoryId: text(input.categoryId, "تصنيف المصروف", 128) as string,
    financeCashAccountId: text(input.financeCashAccountId, "حساب الخزينة أو البنك", 128) as string,
    paymentMethodId: text(input.paymentMethodId, "طريقة الدفع", 128) as string,
    amount: amount(input.amount),
    occurredAt: date(input.occurredAt),
    reference: text(input.reference, "المرجع", 120, true),
    notes: text(input.notes, "الملاحظات", 500, true),
  };
}
