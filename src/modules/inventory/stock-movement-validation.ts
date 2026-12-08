import { AppError } from "@/server/errors/app-error";

export type CreateStockMovementInput = {
  variantId: string;
  type: "RECEIPT" | "ISSUE" | "ADJUSTMENT";
  direction: "IN" | "OUT";
  quantity: string;
  reason: string;
  reference: string;
};

export type ReverseStockMovementInput = { reason: string };

function reject(message: string): never {
  throw new AppError(message, {
    code: "STOCK_MOVEMENT_VALIDATION_ERROR",
    statusCode: 400,
    exposeMessage: true,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseReason(value: unknown): string {
  const reason = typeof value === "string" ? value.trim() : "";
  if (reason.length < 3 || reason.length > 250) {
    return reject("سبب الحركة يجب أن يكون بين 3 و250 حرفًا.");
  }
  return reason;
}

function parseReference(value: unknown): string {
  const reference = typeof value === "string" ? value.trim() : "";
  if (reference.length < 2 || reference.length > 120) {
    return reject("المرجع مطلوب ويجب ألا يتجاوز 120 حرفًا.");
  }
  return reference;
}

function parsePositiveQuantity(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(raw) || /^0+(?:\.0{1,3})?$/.test(raw)) {
    return reject("أدخل كمية أكبر من صفر وبحد أقصى 3 أرقام عشرية.");
  }
  const [whole, fraction = ""] = raw.split(".");
  const normalizedWhole = whole.replace(/^0+(?=\d)/, "");
  return `${normalizedWhole}.${fraction.padEnd(3, "0")}`;
}

export function parseCreateStockMovementInput(value: unknown): CreateStockMovementInput {
  if (!isRecord(value)) return reject("بيانات حركة المخزون غير صحيحة.");
  const allowedKeys = ["variantId", "type", "direction", "quantity", "reason", "reference"];
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    return reject("تحتوي بيانات حركة المخزون على حقول غير مسموح بها.");
  }

  const variantId = typeof value.variantId === "string" ? value.variantId.trim() : "";
  if (variantId.length < 1 || variantId.length > 64) return reject("اختر متغيرًا صحيحًا.");

  if (value.type !== "RECEIPT" && value.type !== "ISSUE" && value.type !== "ADJUSTMENT") {
    return reject("نوع حركة المخزون غير صحيح.");
  }

  let direction: "IN" | "OUT";
  if (value.type === "RECEIPT") {
    if (value.direction !== undefined) return reject("لا يمكن تحديد اتجاه يدوي لحركة الاستلام.");
    direction = "IN";
  } else if (value.type === "ISSUE") {
    if (value.direction !== undefined) return reject("لا يمكن تحديد اتجاه يدوي لحركة الصرف.");
    direction = "OUT";
  } else {
    if (value.direction !== "IN" && value.direction !== "OUT") {
      return reject("حدد اتجاه التسوية: زيادة أو نقص.");
    }
    direction = value.direction;
  }

  return {
    variantId,
    type: value.type,
    direction,
    quantity: parsePositiveQuantity(value.quantity),
    reason: parseReason(value.reason),
    reference: parseReference(value.reference),
  };
}

export function parseReverseStockMovementInput(value: unknown): ReverseStockMovementInput {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "reason")) {
    return reject("بيانات عكس حركة المخزون غير صحيحة.");
  }
  return { reason: parseReason(value.reason) };
}
