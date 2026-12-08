import { AppError } from "@/server/errors/app-error";

export interface CreateProductInput {
  name: string;
  description: string | null;
  categoryId: string;
  basePrice: string;
  isActive: boolean;
  isPublished: boolean;
}

export interface UpdateProductInput {
  name?: string;
  description?: string | null;
  categoryId?: string;
  basePrice?: string;
  isActive?: boolean;
  isPublished?: boolean;
}

function reject(message: string): never {
  throw new AppError(message, { code: "PRODUCT_VALIDATION_ERROR", statusCode: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 2 || name.length > 120) {
    return reject("اسم المنتج يجب أن يكون بين حرفين و120 حرفًا.");
  }
  return name;
}

function parseDescription(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return reject("وصف المنتج غير صحيح.");
  const description = value.trim();
  if (description.length > 2000) return reject("وصف المنتج يجب ألا يتجاوز 2000 حرف.");
  return description || null;
}

function parseCategoryId(value: unknown): string {
  const categoryId = typeof value === "string" ? value.trim() : "";
  if (categoryId.length < 1 || categoryId.length > 64) {
    return reject("يجب اختيار تصنيف صحيح للمنتج.");
  }
  return categoryId;
}

function parseBasePrice(value: unknown): string {
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== "string" || !/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(raw.trim())) {
    return reject("سعر المنتج يجب أن يكون رقمًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.");
  }
  const [whole, fraction = ""] = raw.trim().split(".");
  return `${whole}.${fraction.padEnd(2, "0")}`;
}

function parseBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") return reject(`حالة ${label} غير صحيحة.`);
  return value;
}

const CREATE_KEYS = ["name", "description", "categoryId", "basePrice", "isActive", "isPublished"];

export function parseCreateProductInput(value: unknown): CreateProductInput {
  if (!isRecord(value)) return reject("بيانات المنتج غير صحيحة.");
  if (Object.keys(value).some((key) => !CREATE_KEYS.includes(key))) {
    return reject("تحتوي بيانات المنتج على حقول غير مسموح بها.");
  }

  return {
    name: parseName(value.name),
    description: parseDescription(value.description),
    categoryId: parseCategoryId(value.categoryId),
    basePrice: parseBasePrice(value.basePrice),
    isActive: value.isActive === undefined ? true : parseBoolean(value.isActive, "تفعيل المنتج"),
    isPublished: value.isPublished === undefined ? false : parseBoolean(value.isPublished, "نشر المنتج"),
  };
}

export function parseUpdateProductInput(value: unknown): UpdateProductInput {
  if (!isRecord(value)) return reject("بيانات تعديل المنتج غير صحيحة.");
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) => !CREATE_KEYS.includes(key))) {
    return reject("بيانات تعديل المنتج فارغة أو تحتوي على حقول غير مسموح بها.");
  }

  const result: UpdateProductInput = {};
  if ("name" in value) result.name = parseName(value.name);
  if ("description" in value) result.description = parseDescription(value.description);
  if ("categoryId" in value) result.categoryId = parseCategoryId(value.categoryId);
  if ("basePrice" in value) result.basePrice = parseBasePrice(value.basePrice);
  if ("isActive" in value) result.isActive = parseBoolean(value.isActive, "تفعيل المنتج");
  if ("isPublished" in value) result.isPublished = parseBoolean(value.isPublished, "نشر المنتج");
  return result;
}
