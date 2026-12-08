import { AppError } from "@/server/errors/app-error";

export interface CustomerProfileInput {
  name: string;
  phone: string;
}

export interface CustomerAddressInput {
  label: string;
  recipientName: string;
  phone: string;
  governorate: string;
  city: string;
  district: string;
  streetAddress: string;
  buildingNumber: string;
  floor: string;
  apartment: string;
  landmark: string;
  deliveryNotes: string;
  isDefault: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reject(message: string): never {
  throw new AppError(message, { code: "VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
}

function readText(value: unknown, maxLength: number, field: string, required = false): string {
  const result = typeof value === "string" ? value.trim() : "";
  if (required && result.length === 0) reject(`${field} مطلوب.`);
  if (result.length > maxLength) reject(`${field} أطول من الحد المسموح.`);
  return result;
}

function validatePhone(value: string, field = "رقم الهاتف") {
  const compact = value.replace(/[\s()-]/g, "");
  if (!/^\+?[0-9]{7,16}$/.test(compact)) reject(`${field} غير صحيح.`);
  return compact;
}

export function parseCustomerProfileInput(value: unknown): CustomerProfileInput {
  if (!isRecord(value)) return reject("بيانات الملف الشخصي غير صحيحة.");
  if (Object.keys(value).some((key) => !["name", "phone"].includes(key))) {
    return reject("تحتوي البيانات على حقول غير مسموح بها.");
  }
  const name = readText(value.name, 100, "الاسم", true);
  if (name.length < 2) reject("الاسم يجب أن يتكون من حرفين على الأقل.");
  const phone = validatePhone(readText(value.phone, 24, "رقم الهاتف", true));
  return { name, phone };
}

export function parseCustomerAddressInput(value: unknown): CustomerAddressInput {
  if (!isRecord(value)) return reject("بيانات العنوان غير صحيحة.");
  const allowed = [
    "label", "recipientName", "phone", "governorate", "city", "district",
    "streetAddress", "buildingNumber", "floor", "apartment", "landmark",
    "deliveryNotes", "isDefault",
  ];
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    return reject("تحتوي البيانات على حقول غير مسموح بها.");
  }

  const label = readText(value.label, 40, "اسم العنوان", true);
  const recipientName = readText(value.recipientName, 100, "اسم المستلم", true);
  const phone = validatePhone(readText(value.phone, 24, "رقم الهاتف", true));
  const governorate = readText(value.governorate, 60, "المحافظة", true);
  const city = readText(value.city, 80, "المدينة", true);
  const district = readText(value.district, 80, "المنطقة");
  const streetAddress = readText(value.streetAddress, 200, "اسم الشارع والعنوان", true);
  const buildingNumber = readText(value.buildingNumber, 30, "رقم المبنى");
  const floor = readText(value.floor, 30, "الدور");
  const apartment = readText(value.apartment, 30, "الشقة");
  const landmark = readText(value.landmark, 160, "علامة مميزة");
  const deliveryNotes = readText(value.deliveryNotes, 500, "ملاحظات التوصيل");
  if (typeof value.isDefault !== "boolean") return reject("حالة العنوان الافتراضي غير صحيحة.");
  return {
    label, recipientName, phone, governorate, city, district, streetAddress,
    buildingNumber, floor, apartment, landmark, deliveryNotes, isDefault: value.isDefault,
  };
}

export function parseFavoriteProductInput(value: unknown): { productId: string } {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.productId !== "string") {
    return reject("بيانات المنتج المفضل غير صحيحة.");
  }
  const productId = value.productId.trim();
  if (!productId || productId.length > 64) return reject("المنتج المحدد غير صحيح.");
  return { productId };
}
