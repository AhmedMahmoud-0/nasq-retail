import { AppError } from "@/server/errors/app-error";

export interface PosSessionOpenInput {
  cashAccountId: string;
  openingFloat: string;
  openingNotes: string | null;
}

export interface PosSessionCloseInput {
  sessionId: string;
  countedCash: string;
  closingNotes: string | null;
}

function reject(message: string, code: string): never {
  throw new AppError(message, { code, statusCode: 400, exposeMessage: true });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredId(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 128) {
    reject(`${label} غير صالح.`, "POS_SESSION_ID_INVALID");
  }
  return value.trim();
}

function moneyText(value: unknown, label: string, maxIntegerDigits = 10): string {
  const candidate = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  const pattern = new RegExp(`^\\d{1,${maxIntegerDigits}}(?:\\.\\d{1,2})?$`);
  if (typeof candidate !== "string" || !pattern.test(candidate.trim())) {
    reject(`${label} يجب أن يكون رقمًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.`, "POS_SESSION_AMOUNT_INVALID");
  }
  return candidate.trim();
}

function notesText(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") reject(`${label} غير صالح.`, "POS_SESSION_NOTES_INVALID");
  const trimmed = value.trim();
  if (trimmed.length > 500) reject(`${label} يجب ألا يتجاوز 500 حرف.`, "POS_SESSION_NOTES_INVALID");
  return trimmed || null;
}

export function parsePosSessionOpenInput(value: unknown): PosSessionOpenInput {
  if (!isRecord(value)) reject("بيانات فتح الوردية غير صالحة.", "POS_SESSION_OPEN_BODY_INVALID");
  const allowedKeys = new Set(["cashAccountId", "openingFloat", "openingNotes"]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    reject("تحتوي بيانات فتح الوردية على حقول غير معروفة.", "POS_SESSION_UNKNOWN_FIELD");
  }
  return {
    cashAccountId: requiredId(value.cashAccountId, "خزينة الوردية"),
    openingFloat: moneyText(value.openingFloat, "الرصيد الافتتاحي"),
    openingNotes: notesText(value.openingNotes, "ملاحظات الافتتاح"),
  };
}

export function parsePosSessionCloseInput(value: unknown): PosSessionCloseInput {
  if (!isRecord(value)) reject("بيانات إغلاق الوردية غير صالحة.", "POS_SESSION_CLOSE_BODY_INVALID");
  const allowedKeys = new Set(["sessionId", "countedCash", "closingNotes"]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    reject("تحتوي بيانات إغلاق الوردية على حقول غير معروفة.", "POS_SESSION_UNKNOWN_FIELD");
  }
  return {
    sessionId: requiredId(value.sessionId, "معرّف الوردية"),
    countedCash: moneyText(value.countedCash, "النقدية الفعلية", 14),
    closingNotes: notesText(value.closingNotes, "ملاحظات الإغلاق"),
  };
}
