import { AppError } from "@/server/errors/app-error";

export interface StorefrontCheckoutLineInput {
  variantId: string;
  quantity: number;
  expectedUnitPrice: string;
}

export interface StorefrontCheckoutInput {
  idempotencyKey: string;
  items: StorefrontCheckoutLineInput[];
  addressId: string | null;
  customerName: string;
  phone: string;
  email: string | null;
  governorate: string;
  city: string;
  district: string;
  streetAddress: string;
  buildingNumber: string;
  floor: string;
  apartment: string;
  landmark: string;
  deliveryNotes: string;
  shippingOptionId: string;
  expectedShippingFee: string;
  paymentOptionCode: string;
}

function reject(message: string, code = "CHECKOUT_VALIDATION_ERROR", statusCode = 400): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, max: number, label: string, required = false): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) reject(`${label} مطلوب.`);
  if (text.length > max) reject(`${label} أطول من الحد المسموح.`);
  return text;
}

function readMoney(value: unknown, label: string): string {
  const raw = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(raw)) reject(`${label} غير صالح.`);
  const number = Number(raw);
  if (!Number.isFinite(number) || number < 0 || number > 1_000_000_000) reject(`${label} خارج النطاق المسموح.`);
  return number.toFixed(2);
}

function validatePhone(value: string): string {
  const compact = value.replace(/[\s()-]/g, "");
  if (!/^\+?[0-9]{7,16}$/.test(compact)) reject("رقم الهاتف غير صحيح.");
  return compact;
}

export function parseStorefrontCheckoutInput(value: unknown): StorefrontCheckoutInput {
  if (!isRecord(value)) reject("بيانات إتمام الطلب غير صحيحة.");
  const allowed = [
    "idempotencyKey", "items", "addressId", "customerName", "phone", "email", "governorate", "city",
    "district", "streetAddress", "buildingNumber", "floor", "apartment", "landmark", "deliveryNotes",
    "shippingOptionId", "expectedShippingFee", "paymentOptionCode",
  ];
  if (Object.keys(value).some((key) => !allowed.includes(key))) reject("تحتوي بيانات الطلب على حقول غير مسموح بها.");

  const idempotencyKey = readText(value.idempotencyKey, 64, "مفتاح محاولة الطلب", true);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    reject("مفتاح محاولة الطلب غير صالح.");
  }

  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 50) {
    reject("السلة يجب أن تحتوي على متغير واحد على الأقل وبحد أقصى 50 متغيرًا.");
  }
  const seen = new Set<string>();
  const items: StorefrontCheckoutLineInput[] = value.items.map((raw) => {
    if (!isRecord(raw) || Object.keys(raw).some((key) => !["variantId", "quantity", "expectedUnitPrice"].includes(key))) {
      reject("أحد أصناف الطلب غير صالح.");
    }
    const variantId = readText(raw.variantId, 128, "متغير المنتج", true);
    if (seen.has(variantId)) reject("يوجد متغير مكرر في بيانات السلة.");
    seen.add(variantId);
    if (typeof raw.quantity !== "number" || !Number.isSafeInteger(raw.quantity) || raw.quantity < 1 || raw.quantity > 99) {
      reject("الكمية يجب أن تكون عددًا صحيحًا من 1 إلى 99.");
    }
    return {
      variantId,
      quantity: raw.quantity,
      expectedUnitPrice: readMoney(raw.expectedUnitPrice, "سعر المنتج المتوقع"),
    };
  });

  const addressId = readText(value.addressId, 128, "عنوان التوصيل") || null;
  const customerName = readText(value.customerName, 100, "الاسم الكامل", !addressId);
  if (!addressId && customerName.length < 2) reject("الاسم الكامل يجب أن يتكون من حرفين على الأقل.");
  const phone = addressId ? readText(value.phone, 24, "رقم الهاتف") : validatePhone(readText(value.phone, 24, "رقم الهاتف", true));
  const email = readText(value.email, 254, "البريد الإلكتروني") || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) reject("البريد الإلكتروني غير صحيح.");
  const governorate = readText(value.governorate, 60, "المحافظة", !addressId);
  const city = readText(value.city, 80, "المدينة أو المنطقة", !addressId);
  const district = readText(value.district, 80, "الحي أو المنطقة");
  const streetAddress = readText(value.streetAddress, 200, "الشارع", !addressId);
  const buildingNumber = readText(value.buildingNumber, 30, "رقم العقار");
  const floor = readText(value.floor, 30, "الدور");
  const apartment = readText(value.apartment, 30, "الشقة");
  const landmark = readText(value.landmark, 160, "علامة مميزة");
  const deliveryNotes = readText(value.deliveryNotes, 500, "ملاحظات التوصيل");
  const shippingOptionId = readText(value.shippingOptionId, 128, "خيار الشحن", true);
  const expectedShippingFee = readMoney(value.expectedShippingFee, "تكلفة الشحن المتوقعة");
  const paymentOptionCode = readText(value.paymentOptionCode, 40, "طريقة الدفع", true).toUpperCase();
  if (!/^[A-Z0-9_]+$/.test(paymentOptionCode)) reject("طريقة الدفع غير صالحة.");

  return {
    idempotencyKey, items, addressId, customerName, phone: addressId ? phone : validatePhone(phone), email,
    governorate, city, district, streetAddress, buildingNumber, floor, apartment, landmark, deliveryNotes,
    shippingOptionId, expectedShippingFee, paymentOptionCode,
  };
}
