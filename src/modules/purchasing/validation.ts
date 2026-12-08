import { AppError } from "@/server/errors/app-error";

const MONEY_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;
const QUANTITY_PATTERN = /^\d{1,9}(?:\.\d{1,3})?$/;

function invalid(message: string): never {
  throw new AppError(message, { code: "PURCHASING_VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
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

function money(value: unknown, label: string, allowZero = true): string {
  const normalized = typeof value === "number" ? String(value) : value;
  if (typeof normalized !== "string" || !MONEY_PATTERN.test(normalized)) {
    invalid(`${label} يجب أن يكون مبلغًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.`);
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || (allowZero ? parsed < 0 : parsed <= 0)) {
    invalid(`${label} غير صالح.`);
  }
  return parsed.toFixed(2);
}

function quantity(value: unknown, label: string): string {
  const normalized = typeof value === "number" ? String(value) : value;
  if (typeof normalized !== "string" || !QUANTITY_PATTERN.test(normalized)) {
    invalid(`${label} يجب أن يكون أكبر من صفر وبحد أقصى ثلاث منازل عشرية.`);
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) invalid(`${label} غير صالح.`);
  return parsed.toFixed(3);
}

function ensureKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  const allowedSet = new Set(allowed);
  const unknown = Object.keys(value).find((key) => !allowedSet.has(key));
  if (unknown) invalid(`الحقل ${unknown} غير مسموح به.`);
}

export interface CreatePurchaseInvoiceInput {
  supplierId: string;
  supplierInvoiceNumber: string | null;
  invoiceDate: string;
  notes: string | null;
  discountAmount: string;
  expensesAmount: string;
  items: Array<{
    variantId: string;
    quantity: string;
    unitCost: string;
    discountAmount: string;
  }>;
}

export function parseCreatePurchaseInvoiceInput(value: unknown): CreatePurchaseInvoiceInput {
  const input = objectValue(value, "بيانات الفاتورة");
  ensureKeys(input, ["supplierId", "supplierInvoiceNumber", "invoiceDate", "notes", "discountAmount", "expensesAmount", "items"]);
  const supplierId = text(input.supplierId, "المورد", 128) as string;
  const supplierInvoiceNumber = text(input.supplierInvoiceNumber, "رقم فاتورة المورد", 80, true);
  const invoiceDateValue = text(input.invoiceDate, "تاريخ الفاتورة", 40) as string;
  const invoiceDate = new Date(invoiceDateValue);
  if (Number.isNaN(invoiceDate.getTime())) invalid("تاريخ الفاتورة غير صالح.");
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 200) {
    invalid("يجب إضافة صنف واحد على الأقل، وبحد أقصى 200 صنف.");
  }
  const items = input.items.map((raw, index) => {
    const item = objectValue(raw, `الصنف ${index + 1}`);
    ensureKeys(item, ["variantId", "quantity", "unitCost", "discountAmount"]);
    return {
      variantId: text(item.variantId, `المتغير في الصنف ${index + 1}`, 128) as string,
      quantity: quantity(item.quantity, `الكمية في الصنف ${index + 1}`),
      unitCost: money(item.unitCost, `تكلفة الوحدة في الصنف ${index + 1}`),
      discountAmount: money(item.discountAmount ?? "0", `خصم الصنف ${index + 1}`),
    };
  });
  if (new Set(items.map((item) => item.variantId)).size !== items.length) {
    invalid("لا يمكن تكرار نفس المتغير في أكثر من بند؛ اجمع الكمية في بند واحد.");
  }

  return {
    supplierId,
    supplierInvoiceNumber,
    invoiceDate: invoiceDate.toISOString(),
    notes: text(input.notes, "ملاحظات الفاتورة", 1000, true),
    discountAmount: money(input.discountAmount ?? "0", "خصم الفاتورة"),
    expensesAmount: money(input.expensesAmount ?? "0", "مصاريف الفاتورة"),
    items,
  };
}

export interface CreatePurchasePaymentInput {
  amount: string;
  method: string;
  cashAccountId: string;
  reference: string | null;
  notes: string | null;
  paidAt: string;
}

export function parseCreatePurchasePaymentInput(value: unknown): CreatePurchasePaymentInput {
  const input = objectValue(value, "بيانات الدفعة");
  ensureKeys(input, ["amount", "method", "cashAccountId", "reference", "notes", "paidAt"]);
  const method = text(input.method, "طريقة الدفع", 32) as string;
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(method)) invalid("طريقة الدفع غير معروفة.");
  const paidAtValue = text(input.paidAt ?? new Date().toISOString(), "تاريخ الدفع", 40) as string;
  const paidAt = new Date(paidAtValue);
  if (Number.isNaN(paidAt.getTime())) invalid("تاريخ الدفع غير صالح.");
  return {
    amount: money(input.amount, "مبلغ الدفعة", false),
    method,
    cashAccountId: text(input.cashAccountId, "حساب الخزينة أو البنك", 128) as string,
    reference: text(input.reference, "مرجع الدفع", 120, true),
    notes: text(input.notes, "ملاحظات الدفعة", 500, true),
    paidAt: paidAt.toISOString(),
  };
}

export interface CreatePurchaseReceiptInput {
  notes: string | null;
  receivedAt: string;
  items: Array<{ invoiceItemId: string; quantity: string }>;
}

export function parseCreatePurchaseReceiptInput(value: unknown): CreatePurchaseReceiptInput {
  const input = objectValue(value, "بيانات الاستلام");
  ensureKeys(input, ["notes", "receivedAt", "items"]);
  const receivedAtValue = text(input.receivedAt ?? new Date().toISOString(), "تاريخ الاستلام", 40) as string;
  const receivedAt = new Date(receivedAtValue);
  if (Number.isNaN(receivedAt.getTime())) invalid("تاريخ الاستلام غير صالح.");
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 200) {
    invalid("حدد صنفًا واحدًا على الأقل للاستلام.");
  }
  const items = input.items.map((raw, index) => {
    const item = objectValue(raw, `صنف الاستلام ${index + 1}`);
    ensureKeys(item, ["invoiceItemId", "quantity"]);
    return {
      invoiceItemId: text(item.invoiceItemId, `الصنف ${index + 1}`, 128) as string,
      quantity: quantity(item.quantity, `كمية الاستلام ${index + 1}`),
    };
  });
  if (new Set(items.map((item) => item.invoiceItemId)).size !== items.length) {
    invalid("لا يمكن تكرار نفس بند الفاتورة في مستند الاستلام.");
  }
  return {
    notes: text(input.notes, "ملاحظات الاستلام", 500, true),
    receivedAt: receivedAt.toISOString(),
    items,
  };
}
