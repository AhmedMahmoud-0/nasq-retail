import { AppError } from "@/server/errors/app-error";

export interface CreateCategoryInput {
  name: string;
  description: string | null;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface UpdateCategoryInput {
  name?: string;
  description?: string | null;
  parentId?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

function reject(message: string): never {
  throw new AppError(message, { code: "VALIDATION_ERROR", statusCode: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return reject("اسم التصنيف يجب أن يكون بين حرفين و80 حرفًا.");
  }
  return name;
}

function parseDescription(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return reject("وصف التصنيف غير صحيح.");
  const description = value.trim();
  if (description.length > 500) return reject("وصف التصنيف يجب ألا يتجاوز 500 حرف.");
  return description || null;
}

function parseParentId(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length < 1 || value.trim().length > 64) {
    return reject("التصنيف الرئيسي المحدد غير صحيح.");
  }
  return value.trim();
}

function parseSortOrder(value: unknown, fallback = 0): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 9999) {
    return reject("الترتيب يجب أن يكون رقمًا صحيحًا من 0 إلى 9999.");
  }
  return value;
}

export function parseCreateCategoryInput(value: unknown): CreateCategoryInput {
  if (!isRecord(value)) return reject("بيانات التصنيف غير صحيحة.");
  const allowedKeys = ["name", "description", "parentId", "sortOrder", "isActive"];
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    return reject("تحتوي بيانات التصنيف على حقول غير مسموح بها.");
  }

  if (value.isActive !== undefined && typeof value.isActive !== "boolean") {
    return reject("حالة التصنيف المحددة غير صحيحة.");
  }

  return {
    name: parseName(value.name),
    description: parseDescription(value.description),
    parentId: parseParentId(value.parentId),
    sortOrder: parseSortOrder(value.sortOrder),
    isActive: value.isActive === undefined ? true : value.isActive,
  };
}

export function parseUpdateCategoryInput(value: unknown): UpdateCategoryInput {
  if (!isRecord(value)) return reject("بيانات تعديل التصنيف غير صحيحة.");
  const allowedKeys = ["name", "description", "parentId", "sortOrder", "isActive"];
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) => !allowedKeys.includes(key))) {
    return reject("بيانات تعديل التصنيف فارغة أو تحتوي على حقول غير مسموح بها.");
  }

  const result: UpdateCategoryInput = {};
  if ("name" in value) result.name = parseName(value.name);
  if ("description" in value) result.description = parseDescription(value.description);
  if ("parentId" in value) result.parentId = parseParentId(value.parentId);
  if ("sortOrder" in value) result.sortOrder = parseSortOrder(value.sortOrder);
  if ("isActive" in value) {
    if (typeof value.isActive !== "boolean") return reject("حالة التصنيف المحددة غير صحيحة.");
    result.isActive = value.isActive;
  }
  return result;
}
