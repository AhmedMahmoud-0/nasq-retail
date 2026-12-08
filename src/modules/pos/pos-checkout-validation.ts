import { AppError } from "@/server/errors/app-error";

export interface PosCheckoutLineInput {
  variantId: string;
  quantity: number;
  expectedUnitPrice: string;
  discountPercent: number;
}

export interface PosCheckoutInput {
  idempotencyKey: string;
  financeCashAccountId: string;
  paymentMethodId: string;
  reference: string | null;
  items: PosCheckoutLineInput[];
}

function reject(message: string, code: string): never {
  throw new AppError(message, { code, statusCode: 400, exposeMessage: true });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredId(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 128) {
    reject(`${label} غير صالح.`, "POS_CHECKOUT_ID_INVALID");
  }
  return value.trim();
}

function moneyText(value: unknown): string {
  if (typeof value !== "string" || !/^\d{1,10}(?:\.\d{1,2})?$/.test(value.trim())) {
    reject("سعر الصنف غير صالح. أعد تحميل المنتجات وحاول مرة أخرى.", "POS_CHECKOUT_PRICE_INVALID");
  }
  return value.trim();
}

export function parsePosCheckoutInput(value: unknown): PosCheckoutInput {
  if (!isRecord(value)) reject("بيانات إتمام البيع غير صالحة.", "POS_CHECKOUT_BODY_INVALID");
  const allowedKeys = new Set(["idempotencyKey", "financeCashAccountId", "paymentMethodId", "reference", "items"]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    reject("تحتوي بيانات إتمام البيع على حقول غير معروفة.", "POS_CHECKOUT_UNKNOWN_FIELD");
  }

  const idempotencyKey = value.idempotencyKey;
  if (typeof idempotencyKey !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    reject("معرّف محاولة البيع غير صالح.", "POS_CHECKOUT_IDEMPOTENCY_INVALID");
  }

  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 100) {
    reject("يجب أن تحتوي سلة البيع على صنف واحد على الأقل وبحد أقصى 100 صنف.", "POS_CHECKOUT_ITEMS_INVALID");
  }

  const seenVariants = new Set<string>();
  const items = value.items.map((rawItem): PosCheckoutLineInput => {
    if (!isRecord(rawItem)) reject("أحد أصناف السلة غير صالح.", "POS_CHECKOUT_LINE_INVALID");
    const allowedLineKeys = new Set(["variantId", "quantity", "expectedUnitPrice", "discountPercent"]);
    if (Object.keys(rawItem).some((key) => !allowedLineKeys.has(key))) {
      reject("تحتوي بيانات أحد الأصناف على حقول غير معروفة.", "POS_CHECKOUT_LINE_UNKNOWN_FIELD");
    }

    const variantId = requiredId(rawItem.variantId, "المتغير المخزني");
    if (seenVariants.has(variantId)) reject("لا يمكن تكرار المتغير نفسه في أكثر من سطر.", "POS_CHECKOUT_DUPLICATE_VARIANT");
    seenVariants.add(variantId);

    const quantity = rawItem.quantity;
    if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10000) {
      reject("كمية الصنف غير صالحة.", "POS_CHECKOUT_QUANTITY_INVALID");
    }

    const discountPercent = rawItem.discountPercent;
    if (typeof discountPercent !== "number" || !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100 || Math.round(discountPercent * 100) !== discountPercent * 100) {
      reject("نسبة الخصم يجب أن تكون رقمًا من 0% إلى 100% وبحد أقصى منزلتين عشريتين.", "POS_CHECKOUT_DISCOUNT_INVALID");
    }

    return {
      variantId,
      quantity,
      expectedUnitPrice: moneyText(rawItem.expectedUnitPrice),
      discountPercent,
    };
  });

  const referenceValue = value.reference;
  if (referenceValue !== undefined && referenceValue !== null && typeof referenceValue !== "string") {
    reject("مرجع الدفع غير صالح.", "POS_CHECKOUT_REFERENCE_INVALID");
  }
  const reference = typeof referenceValue === "string" ? referenceValue.trim() || null : null;
  if (reference && reference.length > 120) reject("مرجع الدفع يجب ألا يتجاوز 120 حرفًا.", "POS_CHECKOUT_REFERENCE_INVALID");

  return {
    idempotencyKey,
    financeCashAccountId: requiredId(value.financeCashAccountId, "حساب التحصيل"),
    paymentMethodId: requiredId(value.paymentMethodId, "طريقة الدفع"),
    reference,
    items,
  };
}
