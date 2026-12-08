import { AppError } from "@/server/errors/app-error";

export interface CreateAttributeInput {
  name: string;
  values: string[];
}

export interface AddAttributeValuesInput {
  values: string[];
}

export interface GenerateVariantsInput {
  axes: Array<{ attributeId: string; valueIds: string[] }>;
}

export interface UpdateProductVariantInput {
  barcode?: string | null;
  priceOverride?: string | null;
  isActive?: boolean;
}

function reject(message: string, code = "VARIANT_VALIDATION_ERROR"): never {
  throw new AppError(message, { code, statusCode: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseText(value: unknown, label: string, min: number, max: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < min || text.length > max) return reject(`${label} يجب أن يكون بين ${min} و${max} حرفًا.`);
  return text;
}

function parsePrice(value: unknown): string | null {
  if (value === null || value === "") return null;
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== "string" || !/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(raw.trim())) {
    return reject("سعر الـVariant يجب أن يكون رقمًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.");
  }
  const [whole, fraction = ""] = raw.trim().split(".");
  return `${whole}.${fraction.padEnd(2, "0")}`;
}

export function parseCreateAttributeInput(value: unknown): CreateAttributeInput {
  if (!isRecord(value) || Object.keys(value).some((key) => !["name", "values"].includes(key))) {
    return reject("بيانات الخاصية غير صحيحة.");
  }
  const name = parseText(value.name, "اسم الخاصية", 2, 60);
  if (!Array.isArray(value.values) || value.values.length < 1 || value.values.length > 30) {
    return reject("أضف قيمة واحدة على الأقل، وبحد أقصى 30 قيمة للخاصية.");
  }
  const values = value.values.map((item) => parseText(item, "قيمة الخاصية", 1, 50));
  const normalized = values.map((item) => item.toLocaleLowerCase("ar-EG"));
  if (new Set(normalized).size !== normalized.length) return reject("لا يمكن تكرار نفس القيمة داخل الخاصية.");
  return { name, values };
}


export function parseAddAttributeValuesInput(value: unknown): AddAttributeValuesInput {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "values")) return reject("بيانات قيم الخاصية غير صحيحة.");
  if (!Array.isArray(value.values) || value.values.length < 1 || value.values.length > 30) {
    return reject("أضف قيمة واحدة على الأقل، وبحد أقصى 30 قيمة في العملية الواحدة.");
  }
  const values = value.values.map((item) => parseText(item, "قيمة الخاصية", 1, 50));
  const normalized = values.map((item) => item.toLocaleLowerCase("ar-EG"));
  if (new Set(normalized).size !== normalized.length) return reject("لا يمكن تكرار نفس القيمة داخل الخاصية.");
  return { values };
}

export function parseGenerateVariantsInput(value: unknown): GenerateVariantsInput {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "axes")) return reject("بيانات توليد المتغيرات غير صحيحة.");
  if (!Array.isArray(value.axes) || value.axes.length < 1 || value.axes.length > 4) {
    return reject("اختر خاصية واحدة على الأقل، وبحد أقصى 4 خصائص لكل منتج.");
  }

  const axes = value.axes.map((axis) => {
    if (!isRecord(axis) || Object.keys(axis).some((key) => !["attributeId", "valueIds"].includes(key))) {
      return reject("بيانات إحدى الخصائص المختارة غير صحيحة.");
    }
    const attributeId = parseText(axis.attributeId, "معرّف الخاصية", 1, 64);
    if (!Array.isArray(axis.valueIds) || axis.valueIds.length < 1 || axis.valueIds.length > 25) {
      return reject("اختر قيمة واحدة على الأقل لكل خاصية، وبحد أقصى 25 قيمة.");
    }
    const valueIds = axis.valueIds.map((id) => parseText(id, "معرّف القيمة", 1, 64));
    if (new Set(valueIds).size !== valueIds.length) return reject("لا يمكن تكرار قيمة الخاصية نفسها.");
    return { attributeId, valueIds };
  });

  if (new Set(axes.map((axis) => axis.attributeId)).size !== axes.length) {
    return reject("لا يمكن اختيار الخاصية نفسها أكثر من مرة.");
  }

  const combinationCount = axes.reduce((total, axis) => total * axis.valueIds.length, 1);
  if (combinationCount > 200) return reject("عدد التركيبات يتجاوز الحد المسموح (200 تركيبة). قلّل عدد القيم المختارة.");
  return { axes };
}

export function parseUpdateProductVariantInput(value: unknown): UpdateProductVariantInput {
  if (!isRecord(value)) return reject("بيانات تعديل الـVariant غير صحيحة.");
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) => !["barcode", "priceOverride", "isActive"].includes(key))) {
    return reject("بيانات تعديل الـVariant فارغة أو تحتوي على حقول غير مسموح بها.");
  }
  const result: UpdateProductVariantInput = {};
  if ("barcode" in value) {
    if (value.barcode === null || value.barcode === "") result.barcode = null;
    else {
      const barcode = parseText(value.barcode, "الباركود", 1, 64);
      if (!/^[\p{L}\p{N}_-]+$/u.test(barcode)) return reject("الباركود يسمح بالحروف والأرقام والشرطة فقط.");
      result.barcode = barcode;
    }
  }
  if ("priceOverride" in value) result.priceOverride = parsePrice(value.priceOverride);
  if ("isActive" in value) {
    if (typeof value.isActive !== "boolean") return reject("حالة تفعيل الـVariant غير صحيحة.");
    result.isActive = value.isActive;
  }
  return result;
}
