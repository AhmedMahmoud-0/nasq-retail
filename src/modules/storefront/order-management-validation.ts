import { AppError } from "@/server/errors/app-error";

export const STOREFRONT_ORDER_STATUSES = [
  "RECEIVED",
  "UNDER_REVIEW",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "DELIVERY_FAILED",
] as const;

export type StorefrontOrderStatus = (typeof STOREFRONT_ORDER_STATUSES)[number];

export const STOREFRONT_ORDER_STATUS_LABELS: Record<StorefrontOrderStatus, string> = {
  RECEIVED: "تم استلام الطلب",
  UNDER_REVIEW: "قيد المراجعة",
  PREPARING: "قيد التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  CANCELLED: "ملغي",
  DELIVERY_FAILED: "تعذر التسليم",
};

export const STOREFRONT_PAYMENT_STATUS_LABELS = {
  PENDING: "لم يتم التحصيل",
  PAID: "تم التحصيل",
  FAILED: "فشل الدفع",
  REFUNDED: "تم رد المبلغ",
} as const;

export interface StorefrontOrderListQuery {
  q: string;
  status: StorefrontOrderStatus | null;
  paymentStatus: keyof typeof STOREFRONT_PAYMENT_STATUS_LABELS | null;
  from: Date | null;
  to: Date | null;
  page: number;
  pageSize: number;
}

function reject(message: string, code: string, statusCode = 400): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function parsePositiveInt(value: string | null, fallback: number, max: number): number {
  if (!value) return fallback;
  if (!/^\d+$/.test(value)) reject("قيمة ترقيم النتائج غير صحيحة.", "ORDER_QUERY_INVALID");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) reject("قيمة ترقيم النتائج خارج النطاق المسموح.", "ORDER_QUERY_INVALID");
  return parsed;
}

function parseDate(value: string | null, endOfDay = false): Date | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) reject("صيغة التاريخ غير صحيحة.", "ORDER_QUERY_INVALID");
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) reject("التاريخ المحدد غير صالح.", "ORDER_QUERY_INVALID");
  return date;
}

export function parseStorefrontOrderListQuery(params: URLSearchParams): StorefrontOrderListQuery {
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const rawStatus = params.get("status")?.trim() ?? "";
  const rawPaymentStatus = params.get("paymentStatus")?.trim() ?? "";
  const status = rawStatus ? STOREFRONT_ORDER_STATUSES.find((value) => value === rawStatus) ?? null : null;
  if (rawStatus && !status) reject("حالة الطلب المحددة غير صحيحة.", "ORDER_QUERY_INVALID");
  const paymentStatus = rawPaymentStatus && Object.prototype.hasOwnProperty.call(STOREFRONT_PAYMENT_STATUS_LABELS, rawPaymentStatus)
    ? rawPaymentStatus as keyof typeof STOREFRONT_PAYMENT_STATUS_LABELS
    : null;
  if (rawPaymentStatus && !paymentStatus) reject("حالة الدفع المحددة غير صحيحة.", "ORDER_QUERY_INVALID");
  const from = parseDate(params.get("from"));
  const to = parseDate(params.get("to"), true);
  if (from && to && from > to) reject("تاريخ البداية يجب أن يسبق تاريخ النهاية.", "ORDER_QUERY_INVALID");
  return {
    q,
    status,
    paymentStatus,
    from,
    to,
    page: parsePositiveInt(params.get("page"), 1, 100_000),
    pageSize: parsePositiveInt(params.get("pageSize"), 20, 50),
  };
}

export interface UpdateStorefrontOrderStatusInput {
  status: StorefrontOrderStatus;
  publicNote: string | null;
}

export function parseUpdateStorefrontOrderStatusInput(value: unknown): UpdateStorefrontOrderStatusInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) reject("بيانات تحديث الطلب غير صحيحة.", "ORDER_STATUS_VALIDATION_ERROR");
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !["status", "publicNote"].includes(key))) reject("تحتوي بيانات تحديث الطلب على حقول غير مسموح بها.", "ORDER_STATUS_VALIDATION_ERROR");
  const status = typeof record.status === "string" ? STOREFRONT_ORDER_STATUSES.find((item) => item === record.status) : undefined;
  if (!status) reject("حالة الطلب المطلوبة غير صحيحة.", "ORDER_STATUS_VALIDATION_ERROR");
  if ("publicNote" in record && record.publicNote !== null && typeof record.publicNote !== "string") {
    reject("رسالة تحديث الحالة يجب أن تكون نصًا.", "ORDER_STATUS_VALIDATION_ERROR");
  }
  const publicNote = typeof record.publicNote === "string" ? record.publicNote.trim() : "";
  if (publicNote.length > 500) reject("رسالة تحديث الحالة أطول من الحد المسموح.", "ORDER_STATUS_VALIDATION_ERROR");
  return { status, publicNote: publicNote || null };
}

export interface GuestOrderTrackingInput {
  orderNumber: string;
  phone: string;
}

export function parseGuestOrderTrackingInput(value: unknown): GuestOrderTrackingInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) reject("بيانات تتبع الطلب غير صحيحة.", "ORDER_TRACKING_VALIDATION_ERROR");
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !["orderNumber", "phone"].includes(key))) reject("تحتوي بيانات التتبع على حقول غير مسموح بها.", "ORDER_TRACKING_VALIDATION_ERROR");
  const orderNumber = typeof record.orderNumber === "string" ? record.orderNumber.trim().toUpperCase() : "";
  const phone = typeof record.phone === "string" ? record.phone.trim() : "";
  if (!/^WEB-\d{8}$/.test(orderNumber)) reject("رقم الطلب غير صحيح.", "ORDER_TRACKING_VALIDATION_ERROR");
  const compactPhone = phone.replace(/[\s()-]/g, "");
  if (!/^\+?[0-9]{7,16}$/.test(compactPhone)) reject("رقم الهاتف غير صحيح.", "ORDER_TRACKING_VALIDATION_ERROR");
  return { orderNumber, phone: compactPhone };
}
