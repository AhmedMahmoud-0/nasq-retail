import { AppError } from "@/server/errors/app-error";

function invalid(message: string): never {
  throw new AppError(message, { code: "CASH_MANAGEMENT_VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
}
function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(`${label} غير صالح.`);
  return value as Record<string, unknown>;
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
function ensureKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  const set = new Set(allowed);
  const unexpected = Object.keys(value).find((key) => !set.has(key));
  if (unexpected) invalid(`الحقل ${unexpected} غير مسموح به.`);
}
function code(value: unknown, label: string, max = 32) {
  const normalized = (text(value, label, max) as string).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(normalized)) invalid(`${label} يجب أن يحتوي على أحرف إنجليزية كبيرة وأرقام وشرطة فقط.`);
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
function date(value: unknown, label: string) {
  const raw = text(value, label, 40) as string;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) invalid(`${label} غير صالح.`);
  return parsed.toISOString();
}

export interface CreateFinanceCashAccountInput {
  code: string; name: string; type: "CASH" | "BANK"; chartAccountId: string;
  bankName: string | null; accountHolder: string | null; accountReference: string | null; isDefault: boolean;
}
export function parseCreateFinanceCashAccountInput(value: unknown): CreateFinanceCashAccountInput {
  const input = objectValue(value, "بيانات حساب الخزينة أو البنك");
  ensureKeys(input, ["code", "name", "type", "chartAccountId", "bankName", "accountHolder", "accountReference", "isDefault"]);
  if (input.type !== "CASH" && input.type !== "BANK") invalid("نوع الحساب يجب أن يكون خزينة أو بنكًا.");
  if (input.isDefault !== undefined && typeof input.isDefault !== "boolean") invalid("حالة الحساب الافتراضي غير صالحة.");
  const bankName = text(input.bankName, "اسم البنك", 120, true);
  const accountReference = text(input.accountReference, "مرجع الحساب", 40, true);
  if (input.type === "CASH" && (bankName !== null || accountReference !== null)) {
    invalid("بيانات البنك لا تُستخدم مع حسابات الخزينة النقدية.");
  }
  return {
    code: code(input.code, "كود الحساب", 20),
    name: text(input.name, "اسم الحساب", 120) as string,
    type: input.type,
    chartAccountId: text(input.chartAccountId, "حساب دليل الحسابات", 128) as string,
    bankName,
    accountHolder: text(input.accountHolder, "اسم صاحب الحساب", 120, true),
    accountReference,
    isDefault: input.isDefault === true,
  };
}
export type UpdateFinanceCashAccountInput = Partial<Omit<CreateFinanceCashAccountInput, "code" | "type" | "chartAccountId">> & { isActive?: boolean };
export function parseUpdateFinanceCashAccountInput(value: unknown): UpdateFinanceCashAccountInput {
  const input = objectValue(value, "بيانات تحديث الحساب");
  ensureKeys(input, ["name", "bankName", "accountHolder", "accountReference", "isDefault", "isActive"]);
  const result: UpdateFinanceCashAccountInput = {};
  if (input.name !== undefined) result.name = text(input.name, "اسم الحساب", 120) as string;
  if (input.bankName !== undefined) result.bankName = text(input.bankName, "اسم البنك", 120, true);
  if (input.accountHolder !== undefined) result.accountHolder = text(input.accountHolder, "اسم صاحب الحساب", 120, true);
  if (input.accountReference !== undefined) result.accountReference = text(input.accountReference, "مرجع الحساب", 40, true);
  if (input.isDefault !== undefined) { if (typeof input.isDefault !== "boolean") invalid("حالة الحساب الافتراضي غير صالحة."); result.isDefault = input.isDefault; }
  if (input.isActive !== undefined) { if (typeof input.isActive !== "boolean") invalid("حالة الحساب غير صالحة."); result.isActive = input.isActive; }
  if (!Object.keys(result).length) invalid("لا توجد بيانات لتحديثها.");
  return result;
}

export interface CreateFinancePaymentMethodInput { code: string; name: string; requiresReference: boolean; }
export function parseCreateFinancePaymentMethodInput(value: unknown): CreateFinancePaymentMethodInput {
  const input = objectValue(value, "بيانات طريقة الدفع");
  ensureKeys(input, ["code", "name", "requiresReference"]);
  if (input.requiresReference !== undefined && typeof input.requiresReference !== "boolean") invalid("إعداد المرجع غير صالح.");
  return { code: code(input.code, "كود طريقة الدفع"), name: text(input.name, "اسم طريقة الدفع", 80) as string, requiresReference: input.requiresReference === true };
}
export function parseUpdateFinancePaymentMethodInput(value: unknown) {
  const input = objectValue(value, "بيانات تحديث طريقة الدفع");
  ensureKeys(input, ["name", "requiresReference", "isActive"]);
  const result: { name?: string; requiresReference?: boolean; isActive?: boolean } = {};
  if (input.name !== undefined) result.name = text(input.name, "اسم طريقة الدفع", 80) as string;
  if (input.requiresReference !== undefined) { if (typeof input.requiresReference !== "boolean") invalid("إعداد المرجع غير صالح."); result.requiresReference = input.requiresReference; }
  if (input.isActive !== undefined) { if (typeof input.isActive !== "boolean") invalid("حالة طريقة الدفع غير صالحة."); result.isActive = input.isActive; }
  if (!Object.keys(result).length) invalid("لا توجد بيانات لتحديثها.");
  return result;
}

export interface CreateCashMovementInput {
  direction: "RECEIPT" | "PAYMENT"; financeCashAccountId: string; paymentMethodId: string;
  counterAccountId: string; amount: string; reference: string | null; notes: string | null; occurredAt: string;
}
export function parseCreateCashMovementInput(value: unknown): CreateCashMovementInput {
  const input = objectValue(value, "بيانات حركة الأموال");
  ensureKeys(input, ["direction", "financeCashAccountId", "paymentMethodId", "counterAccountId", "amount", "reference", "notes", "occurredAt"]);
  if (input.direction !== "RECEIPT" && input.direction !== "PAYMENT") invalid("نوع حركة الأموال غير صالح.");
  return {
    direction: input.direction,
    financeCashAccountId: text(input.financeCashAccountId, "حساب الخزينة أو البنك", 128) as string,
    paymentMethodId: text(input.paymentMethodId, "طريقة الدفع", 128) as string,
    counterAccountId: text(input.counterAccountId, "الحساب المقابل", 128) as string,
    amount: amount(input.amount),
    reference: text(input.reference, "مرجع الحركة", 120, true),
    notes: text(input.notes, "البيان", 500, true),
    occurredAt: date(input.occurredAt ?? new Date().toISOString(), "تاريخ الحركة"),
  };
}
