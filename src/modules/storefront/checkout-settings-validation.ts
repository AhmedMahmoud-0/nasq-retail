import { AppError } from "@/server/errors/app-error";

export interface StorefrontShippingOptionInput {
  name: string;
  description: string | null;
  fee: string;
  coveredGovernorates: string[];
  isActive: boolean;
}

function reject(message: string): never {
  throw new AppError(message, { code: "VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseFields(value: unknown, partial: boolean): Partial<StorefrontShippingOptionInput> {
  if (!isRecord(value)) return reject("بيانات خيار الشحن غير صحيحة.");
  const allowed = ["name", "description", "fee", "coveredGovernorates", "isActive"];
  if (Object.keys(value).some((key) => !allowed.includes(key))) return reject("تحتوي بيانات الشحن على حقول غير مسموح بها.");
  if (!partial && allowed.some((key) => !(key in value))) return reject("أكمل جميع بيانات خيار الشحن.");
  if (partial && Object.keys(value).length === 0) return reject("لم يتم إرسال أي تغيير.");

  const result: Partial<StorefrontShippingOptionInput> = {};
  if ("name" in value) {
    const name = typeof value.name === "string" ? value.name.trim() : "";
    if (name.length < 2 || name.length > 100) return reject("اسم خيار الشحن يجب أن يكون بين حرفين و100 حرف.");
    result.name = name;
  }
  if ("description" in value) {
    const description = typeof value.description === "string" ? value.description.trim() : "";
    if (description.length > 240) return reject("وصف خيار الشحن أطول من الحد المسموح.");
    result.description = description || null;
  }
  if ("fee" in value) {
    const raw = typeof value.fee === "string" ? value.fee.trim() : typeof value.fee === "number" && Number.isFinite(value.fee) ? String(value.fee) : "";
    if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(raw)) return reject("تكلفة الشحن يجب أن تكون مبلغًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.");
    const fee = Number(raw);
    if (!Number.isFinite(fee) || fee > 100_000_000) return reject("تكلفة الشحن خارج النطاق المسموح.");
    result.fee = fee.toFixed(2);
  }
  if ("coveredGovernorates" in value) {
    if (!Array.isArray(value.coveredGovernorates) || value.coveredGovernorates.length > 50) return reject("قائمة المحافظات غير صحيحة.");
    const entries = value.coveredGovernorates.map((item) => typeof item === "string" ? item.trim() : "");
    if (entries.some((item) => item.length < 2 || item.length > 60)) return reject("اسم المحافظة يجب أن يكون بين حرفين و60 حرفًا.");
    const normalized = entries.map((item) => item.toLocaleLowerCase("ar-EG"));
    if (new Set(normalized).size !== entries.length) return reject("تحتوي قائمة المحافظات على اسم مكرر.");
    result.coveredGovernorates = entries;
  }
  if ("isActive" in value) {
    if (typeof value.isActive !== "boolean") return reject("حالة تفعيل خيار الشحن غير صحيحة.");
    result.isActive = value.isActive;
  }
  return result;
}

export function parseCreateStorefrontShippingOptionInput(value: unknown): StorefrontShippingOptionInput {
  return parseFields(value, false) as StorefrontShippingOptionInput;
}

export function parseUpdateStorefrontShippingOptionInput(value: unknown): Partial<StorefrontShippingOptionInput> {
  return parseFields(value, true);
}

export function parseStorefrontPaymentOptionToggle(value: unknown): { code: string; isActive: boolean } {
  if (!isRecord(value) || Object.keys(value).some((key) => !["code", "isActive"].includes(key))) return reject("بيانات طريقة الدفع غير صحيحة.");
  const code = typeof value.code === "string" ? value.code.trim().toUpperCase() : "";
  if (!code || code.length > 40) return reject("طريقة الدفع غير صحيحة.");
  if (code !== "CASH_ON_DELIVERY") return reject("طريقة الدفع المطلوبة غير مدعومة حاليًا.");
  if (typeof value.isActive !== "boolean") return reject("حالة طريقة الدفع غير صحيحة.");
  return { code, isActive: value.isActive };
}
