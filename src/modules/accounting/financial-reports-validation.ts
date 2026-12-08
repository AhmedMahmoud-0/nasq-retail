import { AppError } from "@/server/errors/app-error";

export const FINANCIAL_REPORT_TYPES = [
  "general-ledger",
  "trial-balance",
  "profit-loss",
  "cash-flow",
  "supplier-balances",
  "inventory-valuation",
] as const;

export type FinancialReportType = (typeof FINANCIAL_REPORT_TYPES)[number];

export interface FinancialReportQuery {
  type: FinancialReportType;
  fromDate: string;
  toDate: string;
  from: Date;
  toExclusive: Date;
  accountId: string | null;
}

function invalid(message: string): never {
  throw new AppError(message, {
    code: "FINANCIAL_REPORT_QUERY_INVALID",
    statusCode: 400,
    exposeMessage: true,
  });
}

function parseDateOnly(value: string, label: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid(`${label} يجب أن يكون بالتنسيق YYYY-MM-DD.`);
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    invalid(`${label} غير صالح.`);
  }
  return parsed;
}

function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDay(date: Date): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + 1);
  return result;
}

export function parseFinancialReportQuery(params: URLSearchParams): FinancialReportQuery {
  const rawType = params.get("type");
  if (!rawType || !FINANCIAL_REPORT_TYPES.includes(rawType as FinancialReportType)) {
    invalid("نوع التقرير غير محدد أو غير مدعوم.");
  }

  const today = new Date();
  const defaultTo = toDateOnly(today);
  const defaultFrom = `${defaultTo.slice(0, 8)}01`;
  const fromDate = params.get("from") ?? defaultFrom;
  const toDate = params.get("to") ?? defaultTo;
  const from = parseDateOnly(fromDate, "تاريخ البداية");
  const to = parseDateOnly(toDate, "تاريخ النهاية");

  if (from.getTime() > to.getTime()) {
    invalid("تاريخ البداية يجب ألا يكون بعد تاريخ النهاية.");
  }

  const accountIdValue = params.get("accountId");
  const accountId = accountIdValue?.trim() || null;
  if (accountId && accountId.length > 128) {
    invalid("معرّف الحساب غير صالح.");
  }

  if (accountId && rawType !== "general-ledger") {
    invalid("اختيار حساب محدد متاح في تقرير دفتر الأستاذ فقط.");
  }

  return {
    type: rawType as FinancialReportType,
    fromDate,
    toDate,
    from,
    toExclusive: addUtcDay(to),
    accountId,
  };
}
