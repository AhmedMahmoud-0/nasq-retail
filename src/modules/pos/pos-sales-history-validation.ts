import { AppError } from "@/server/errors/app-error";

export interface PosSalesHistoryQuery {
  search: string;
  from: Date | null;
  to: Date | null;
  paymentMethodId: string | null;
  cashierUserId: string | null;
  page: number;
  pageSize: number;
}

function reject(message: string, code: string): never {
  throw new AppError(message, { code, statusCode: 400, exposeMessage: true });
}

function parseDate(value: string | null, label: string, endOfDay: boolean): Date | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    reject(`${label} غير صالح. استخدم صيغة السنة-الشهر-اليوم.`, "POS_SALES_HISTORY_DATE_INVALID");
  }
  const utcDate = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(utcDate.getTime()) || utcDate.toISOString().slice(0, 10) !== value) {
    reject(`${label} غير صالح.`, "POS_SALES_HISTORY_DATE_INVALID");
  }

  // Date inputs represent Cairo calendar days. Convert those boundaries to UTC
  // so summer-time offset changes do not shift the user's selected day.
  const midday = new Date(utcDate.getTime() + 12 * 60 * 60 * 1000);
  const offsetPart = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    timeZoneName: "longOffset",
  }).formatToParts(midday).find((part) => part.type === "timeZoneName")?.value ?? "GMT+02:00";
  const offsetMatch = /^GMT([+-])(\d{2}):(\d{2})$/.exec(offsetPart);
  const offsetHours = offsetMatch ? Number(offsetMatch[2]) : 2;
  const offsetMinutes = offsetMatch ? Number(offsetMatch[3]) : 0;
  const offset = (offsetHours * 60 + offsetMinutes) * (offsetMatch?.[1] === "-" ? -1 : 1);
  const localBoundary = utcDate.getTime() + (endOfDay ? 86_399_999 : 0);
  return new Date(localBoundary - offset * 60_000);
}

function parsePositiveInteger(value: string | null, fallback: number, maximum: number, label: string): number {
  if (value === null || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value)) reject(`${label} غير صالح.`, "POS_SALES_HISTORY_PAGINATION_INVALID");
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum) {
    reject(`${label} خارج النطاق المسموح.`, "POS_SALES_HISTORY_PAGINATION_INVALID");
  }
  return number;
}

function parseOptionalId(value: string | null, label: string): string | null {
  if (!value?.trim()) return null;
  const id = value.trim();
  if (id.length > 128) reject(`${label} غير صالح.`, "POS_SALES_HISTORY_FILTER_INVALID");
  return id;
}

export function parsePosSalesHistoryQuery(params: URLSearchParams): PosSalesHistoryQuery {
  const search = (params.get("search") ?? "").trim();
  if (search.length > 100) reject("عبارة البحث يجب ألا تتجاوز 100 حرف.", "POS_SALES_HISTORY_SEARCH_INVALID");

  const from = parseDate(params.get("from"), "تاريخ البداية", false);
  const to = parseDate(params.get("to"), "تاريخ النهاية", true);
  if (from && to && from > to) reject("تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.", "POS_SALES_HISTORY_DATE_RANGE_INVALID");

  const allowed = new Set(["search", "from", "to", "paymentMethodId", "cashierUserId", "page", "pageSize"]);
  for (const key of params.keys()) {
    if (!allowed.has(key)) reject("تحتوي عوامل التصفية على حقول غير معروفة.", "POS_SALES_HISTORY_UNKNOWN_FILTER");
  }

  return {
    search,
    from,
    to,
    paymentMethodId: parseOptionalId(params.get("paymentMethodId"), "طريقة الدفع"),
    cashierUserId: parseOptionalId(params.get("cashierUserId"), "الكاشير"),
    page: parsePositiveInteger(params.get("page"), 1, 1_000_000, "رقم الصفحة"),
    pageSize: parsePositiveInteger(params.get("pageSize"), 20, 50, "حجم الصفحة"),
  };
}
