import { AppError } from "@/server/errors/app-error";

export interface CreateSupplierInput {
  code: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
}

export type UpdateSupplierInput = Partial<Omit<CreateSupplierInput, "code">> & {
  code?: string;
};

function reject(message: string): never {
  throw new AppError(message, { code: "VALIDATION_ERROR", statusCode: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCode(value: unknown): string {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(code)) {
    return reject("كود المورد يجب أن يتكون من 2 إلى 30 حرفًا أو رقمًا، ويمكن استخدام الشرطة فقط.");
  }
  return code;
}

function parseText(value: unknown, label: string, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return reject(`${label} غير صحيح.`);
  const text = value.trim();
  if (text.length > maxLength) return reject(`${label} يجب ألا يتجاوز ${maxLength} حرفًا.`);
  return text || null;
}

function parseName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 2 || name.length > 120) {
    return reject("اسم المورد يجب أن يكون بين حرفين و120 حرفًا.");
  }
  return name;
}

function parseEmail(value: unknown): string | null {
  const email = parseText(value, "البريد الإلكتروني", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reject("صيغة البريد الإلكتروني غير صحيحة.");
  }
  return email?.toLowerCase() ?? null;
}

function parsePhone(value: unknown): string | null {
  const rawPhone = parseText(value, "رقم الهاتف", 30);
  const phone = rawPhone?.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))) ?? null;
  if (phone && !/^[+\d\s().-]+$/.test(phone)) return reject("رقم الهاتف يحتوي على رموز غير مسموح بها.");
  return phone;
}

function parseStatus(value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") return reject("حالة المورد غير صحيحة.");
  return value;
}

const ALLOWED_KEYS = ["code", "name", "contactPerson", "phone", "email", "address", "notes", "isActive"] as const;

function rejectUnknownKeys(value: Record<string, unknown>, allowCode: boolean) {
  const allowed = new Set<string>(
    allowCode ? ALLOWED_KEYS : ALLOWED_KEYS.filter((key) => key !== "code"),
  );
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    return reject("تحتوي بيانات المورد على حقول غير مسموح بها.");
  }
}

function parseFields(value: Record<string, unknown>, includeDefaults: boolean): CreateSupplierInput | UpdateSupplierInput {
  const result: UpdateSupplierInput = {};
  if ("code" in value) result.code = parseCode(value.code);
  if ("name" in value) result.name = parseName(value.name);
  if ("contactPerson" in value) result.contactPerson = parseText(value.contactPerson, "اسم مسؤول التواصل", 100);
  if ("phone" in value) result.phone = parsePhone(value.phone);
  if ("email" in value) result.email = parseEmail(value.email);
  if ("address" in value) result.address = parseText(value.address, "العنوان", 300);
  if ("notes" in value) result.notes = parseText(value.notes, "الملاحظات", 500);
  if ("isActive" in value) result.isActive = parseStatus(value.isActive, true);

  if (!includeDefaults) return result;
  return {
    code: result.code ?? reject("كود المورد مطلوب."),
    name: result.name ?? reject("اسم المورد مطلوب."),
    contactPerson: result.contactPerson ?? null,
    phone: result.phone ?? null,
    email: result.email ?? null,
    address: result.address ?? null,
    notes: result.notes ?? null,
    isActive: result.isActive ?? true,
  };
}

export function parseCreateSupplierInput(value: unknown): CreateSupplierInput {
  if (!isRecord(value)) return reject("بيانات المورد غير صحيحة.");
  rejectUnknownKeys(value, true);
  if (value.isActive !== undefined && typeof value.isActive !== "boolean") return reject("حالة المورد غير صحيحة.");
  return parseFields(value, true) as CreateSupplierInput;
}

export function parseUpdateSupplierInput(value: unknown): UpdateSupplierInput {
  if (!isRecord(value)) return reject("بيانات تعديل المورد غير صحيحة.");
  rejectUnknownKeys(value, true);
  if (Object.keys(value).length === 0) return reject("لم يتم إرسال أي بيانات لتعديل المورد.");
  return parseFields(value, false) as UpdateSupplierInput;
}
