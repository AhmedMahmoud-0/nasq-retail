import { AppError } from "@/server/errors/app-error";

export interface CartItemInput {
  variantId: string;
  quantity: number;
}

const MAX_CART_ITEMS = 50;
const MAX_CART_QUANTITY = 99;

function reject(message: string, code: string, statusCode = 400): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseLine(value: unknown): CartItemInput {
  if (!isRecord(value)) reject("أحد أصناف السلة غير صالح.", "CART_ITEM_INVALID");
  if (Object.keys(value).some((key) => key !== "variantId" && key !== "quantity")) {
    reject("تحتوي بيانات الصنف على حقول غير معروفة.", "CART_ITEM_UNKNOWN_FIELD");
  }
  const variantId = value.variantId;
  const quantity = value.quantity;
  if (typeof variantId !== "string" || !variantId.trim() || variantId.trim().length > 128) {
    reject("متغير المنتج غير صالح.", "CART_VARIANT_ID_INVALID");
  }
  if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_CART_QUANTITY) {
    reject("الكمية يجب أن تكون عددًا صحيحًا من 1 إلى 99.", "CART_QUANTITY_INVALID");
  }
  return { variantId: variantId.trim(), quantity };
}

export function parseCartItemInput(value: unknown): CartItemInput {
  return parseLine(value);
}

export function parseCartItemsInput(value: unknown): CartItemInput[] {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "items")) {
    reject("بيانات السلة غير صالحة.", "CART_BODY_INVALID");
  }
  if (!Array.isArray(value.items) || value.items.length > MAX_CART_ITEMS) {
    reject("السلة لا يمكن أن تتجاوز 50 متغيرًا مختلفًا.", "CART_ITEMS_INVALID");
  }

  const merged = new Map<string, number>();
  for (const raw of value.items) {
    const line = parseLine(raw);
    const quantity = (merged.get(line.variantId) ?? 0) + line.quantity;
    if (quantity > MAX_CART_QUANTITY) reject("إجمالي كمية المتغير الواحد لا يمكن أن يتجاوز 99.", "CART_QUANTITY_INVALID");
    merged.set(line.variantId, quantity);
  }
  return Array.from(merged, ([variantId, quantity]) => ({ variantId, quantity }));
}

export function parseCartQuantityInput(value: unknown): { quantity: number } {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "quantity")) {
    reject("بيانات تحديث الكمية غير صالحة.", "CART_QUANTITY_BODY_INVALID");
  }
  const line = parseLine({ variantId: "quantity-validation", quantity: value.quantity });
  return { quantity: line.quantity };
}

export function parseCartReplacementInput(value: unknown): { newVariantId: string } {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "newVariantId")) {
    reject("بيانات تغيير المتغير غير صالحة.", "CART_REPLACEMENT_BODY_INVALID");
  }
  const newVariantId = value.newVariantId;
  if (typeof newVariantId !== "string" || !newVariantId.trim() || newVariantId.trim().length > 128) {
    reject("المتغير البديل غير صالح.", "CART_REPLACEMENT_VARIANT_INVALID");
  }
  return { newVariantId: newVariantId.trim() };
}
