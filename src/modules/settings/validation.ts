import { AppError } from "@/server/errors/app-error";

export interface BusinessSettingsInput {
  storeName: string;
  currencyCode: string;
  timeZone: string;
}

function reject(message: string): never {
  throw new AppError(message, { code: "VALIDATION_ERROR", statusCode: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseBusinessSettingsInput(value: unknown): BusinessSettingsInput {
  if (!isRecord(value)) return reject("بيانات إعدادات النشاط غير صحيحة.");
  const allowedKeys = ["storeName", "currencyCode", "timeZone"];
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    return reject("تحتوي الإعدادات على حقول غير مسموح بها.");
  }

  const storeName = typeof value.storeName === "string" ? value.storeName.trim() : "";
  const currencyCode = typeof value.currencyCode === "string" ? value.currencyCode.trim().toUpperCase() : "";
  const timeZone = typeof value.timeZone === "string" ? value.timeZone.trim() : "";

  if (storeName.length < 2 || storeName.length > 100) {
    return reject("اسم المتجر يجب أن يكون بين حرفين و100 حرف.");
  }
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    return reject("رمز العملة يجب أن يتكون من ثلاثة أحرف إنجليزية كبيرة، مثل EGP.");
  }
  if (!Intl.supportedValuesOf("currency").includes(currencyCode)) {
    return reject("رمز العملة غير معروف أو غير مدعوم.");
  }
  if (!timeZone || timeZone.length > 100) return reject("اختر منطقة زمنية صحيحة.");
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
  } catch {
    return reject("المنطقة الزمنية المحددة غير معروفة.");
  }

  return { storeName, currencyCode, timeZone };
}
