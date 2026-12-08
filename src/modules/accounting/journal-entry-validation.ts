import { AppError } from "@/server/errors/app-error";

const MONEY_PATTERN = /^\d{1,14}(?:\.\d{1,2})?$/;

function invalid(message: string): never {
  throw new AppError(message, { code: "JOURNAL_ENTRY_VALIDATION_ERROR", statusCode: 400, exposeMessage: true });
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(`${label} غير صالح.`);
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, max: number, optional = false): string | null {
  if (value === undefined || value === null || value === "") {
    if (optional) return null;
    invalid(`${label} مطلوب.`);
  }
  if (typeof value !== "string") invalid(`${label} غير صالح.`);
  const normalized = value.trim();
  if (!normalized && optional) return null;
  if (!normalized) invalid(`${label} مطلوب.`);
  if (normalized.length > max) invalid(`${label} يجب ألا يتجاوز ${max} حرفًا.`);
  return normalized;
}

function money(value: unknown, label: string): string {
  const raw = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  if (!MONEY_PATTERN.test(raw)) invalid(`${label} يجب أن يكون مبلغًا موجبًا أو صفرًا وبحد أقصى منزلتين عشريتين.`);
  const [whole, fraction = ""] = raw.split(".");
  return `${whole.replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

function date(value: unknown, label: string): string {
  const normalized = text(value, label, 40) as string;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) invalid(`${label} غير صالح.`);
  return parsed.toISOString();
}

function ensureKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  const allowedSet = new Set(allowed);
  const unknown = Object.keys(value).find((key) => !allowedSet.has(key));
  if (unknown) invalid(`الحقل ${unknown} غير مسموح به.`);
}

export interface JournalEntryLineInput {
  chartAccountId: string;
  debit: string;
  credit: string;
  description: string | null;
}

export interface JournalEntryDraftInput {
  entryDate: string;
  description: string;
  reference: string | null;
  lines: JournalEntryLineInput[];
}

export function parseJournalEntryDraftInput(value: unknown): JournalEntryDraftInput {
  const input = record(value, "بيانات القيد");
  ensureKeys(input, ["entryDate", "description", "reference", "lines"]);
  if (!Array.isArray(input.lines) || input.lines.length < 2 || input.lines.length > 100) {
    invalid("يجب أن يحتوي القيد على سطرين على الأقل وبحد أقصى 100 سطر.");
  }

  const lines = input.lines.map((raw, index) => {
    const line = record(raw, `السطر ${index + 1}`);
    ensureKeys(line, ["chartAccountId", "debit", "credit", "description"]);
    const debit = money(line.debit ?? "0", `مدين السطر ${index + 1}`);
    const credit = money(line.credit ?? "0", `دائن السطر ${index + 1}`);
    const hasDebit = debit !== "0.00";
    const hasCredit = credit !== "0.00";
    if (hasDebit === hasCredit) invalid(`السطر ${index + 1}: يجب أن يحتوي على مدين أو دائن موجب واحد فقط.`);
    return {
      chartAccountId: text(line.chartAccountId, `الحساب في السطر ${index + 1}`, 128) as string,
      debit,
      credit,
      description: text(line.description, `وصف السطر ${index + 1}`, 300, true),
    };
  });

  return {
    entryDate: date(input.entryDate, "تاريخ القيد"),
    description: text(input.description, "بيان القيد", 500) as string,
    reference: text(input.reference, "المرجع", 120, true),
    lines,
  };
}

export function parseReverseJournalEntryInput(value: unknown): { reason: string } {
  const input = record(value, "بيانات عكس القيد");
  ensureKeys(input, ["reason"]);
  return { reason: text(input.reason, "سبب العكس", 500) as string };
}
