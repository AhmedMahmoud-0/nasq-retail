import { AppError } from "@/server/errors/app-error";
import { parseCreateProductInput } from "./product-validation";

export const PRODUCT_CSV_MAX_BYTES = 5 * 1024 * 1024;
export const PRODUCT_CSV_MAX_ROWS = 1000;

export const PRODUCT_CSV_HEADERS = [
  "name",
  "description",
  "category_slug",
  "base_price",
  "is_active",
  "is_published",
] as const;

export interface ProductCsvImportRow {
  line: number;
  name: string;
  description: string | null;
  categorySlug: string;
  basePrice: string;
  isActive: boolean;
  isPublished: boolean;
}

export interface ProductCsvExportRow {
  name: string;
  description: string | null;
  categorySlug: string;
  basePrice: string;
  isActive: boolean;
  isPublished: boolean;
}

function csvError(message: string): never {
  throw new AppError(message, { code: "PRODUCT_CSV_INVALID", statusCode: 400 });
}

function parseCsvMatrix(source: string): Array<{ cells: string[]; line: number }> {
  const rows: Array<{ cells: string[]; line: number }> = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let quoteClosed = false;
  let line = 1;
  let rowLine = 1;

  const finishCell = () => {
    cells.push(cell);
    cell = "";
    quoteClosed = false;
  };
  const finishRow = () => {
    finishCell();
    if (cells.some((value) => value.trim() !== "")) rows.push({ cells, line: rowLine });
    cells = [];
    line += 1;
    rowLine = line;
  };

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else if (character === "\n") {
        cell += "\n";
        line += 1;
      } else if (character === "\r") {
        if (source[index + 1] === "\n") index += 1;
        cell += "\n";
        line += 1;
      } else {
        cell += character;
      }
      continue;
    }

    if (quoteClosed) {
      if (character === ",") finishCell();
      else if (character === "\n" || character === "\r") {
        if (character === "\r" && source[index + 1] === "\n") index += 1;
        finishRow();
      } else if (character === " " || character === "\t") {
        // Whitespace after a closing quote is tolerated for common spreadsheet exports.
      } else {
        csvError(`تنسيق CSV غير صحيح عند السطر ${line}: بيانات بعد إغلاق الحقل المقتبس.`);
      }
      continue;
    }

    if (character === '"') {
      if (cell.length !== 0) csvError(`تنسيق CSV غير صحيح عند السطر ${line}: علامة اقتباس في موضع غير متوقع.`);
      quoted = true;
    } else if (character === ",") finishCell();
    else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      finishRow();
    } else cell += character;
  }

  if (quoted) csvError(`ملف CSV يحتوي على علامة اقتباس غير مغلقة قرب السطر ${rowLine}.`);
  finishCell();
  if (cells.some((value) => value.trim() !== "")) rows.push({ cells, line: rowLine });
  return rows;
}

function parseBoolean(value: string, field: string, line: number, fallback: boolean): boolean {
  const normalized = value.trim().toLocaleLowerCase("en-US");
  if (!normalized) return fallback;
  if (["true", "1"].includes(normalized)) return true;
  if (["false", "0"].includes(normalized)) return false;
  csvError(`قيمة ${field} غير صحيحة في السطر ${line}. استخدم true أو false.`);
}

export function parseProductsCsv(source: string): ProductCsvImportRow[] {
  const normalizedSource = source.replace(/^\uFEFF/, "");
  if (!normalizedSource.trim()) csvError("ملف CSV فارغ.");

  const rows = parseCsvMatrix(normalizedSource);
  if (rows.length < 2) csvError("أضف صفًا واحدًا على الأقل بعد عناوين الأعمدة.");

  const headers = rows[0].cells.map((header) => header.trim().toLocaleLowerCase("en-US"));
  if (headers.some((header) => !header)) csvError("توجد خانة عنوان عمود فارغة في ملف CSV.");
  if (new Set(headers).size !== headers.length) csvError("يوجد عنوان عمود مكرر في ملف CSV.");
  const allowedHeaders = new Set<string>(PRODUCT_CSV_HEADERS);
  const unknownHeader = headers.find((header) => !allowedHeaders.has(header));
  if (unknownHeader) csvError(`اسم العمود ${unknownHeader} غير مدعوم.`);

  for (const required of ["name", "category_slug", "base_price"]) {
    if (!headers.includes(required)) csvError(`عمود ${required} مطلوب في ملف CSV.`);
  }

  const headerIndex = new Map(headers.map((header, index) => [header, index]));
  const valueAt = (cells: string[], key: string) => {
    const index = headerIndex.get(key);
    return index === undefined ? "" : (cells[index] ?? "").trim();
  };

  const dataRows = rows.slice(1);
  if (dataRows.length > PRODUCT_CSV_MAX_ROWS) {
    csvError(`الحد الأقصى للاستيراد هو ${PRODUCT_CSV_MAX_ROWS} منتج في المرة الواحدة.`);
  }

  return dataRows.map(({ cells, line }) => {
    if (cells.length > headers.length) csvError(`عدد الأعمدة غير متطابق في السطر ${line}.`);
    const categorySlug = valueAt(cells, "category_slug");
    if (!categorySlug || categorySlug.length > 64) csvError(`رمز التصنيف غير صحيح في السطر ${line}.`);

    const isActive = parseBoolean(valueAt(cells, "is_active"), "حالة التفعيل", line, true);
    const isPublished = parseBoolean(valueAt(cells, "is_published"), "حالة النشر", line, false);

    try {
      const parsed = parseCreateProductInput({
        name: valueAt(cells, "name"),
        description: valueAt(cells, "description"),
        categoryId: categorySlug,
        basePrice: valueAt(cells, "base_price"),
        isActive,
        isPublished,
      });
      return {
        line,
        name: parsed.name,
        description: parsed.description,
        categorySlug,
        basePrice: parsed.basePrice,
        isActive: parsed.isActive,
        isPublished: parsed.isPublished,
      };
    } catch (error) {
      if (error instanceof Error) csvError(`السطر ${line}: ${error.message}`);
      throw error;
    }
  });
}

function escapeCsvCell(value: string): string {
  const safeValue = /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

export function buildProductsCsv(products: ProductCsvExportRow[]): string {
  const lines = [PRODUCT_CSV_HEADERS.join(",")];
  for (const product of products) {
    lines.push([
      product.name,
      product.description ?? "",
      product.categorySlug,
      product.basePrice,
      product.isActive ? "true" : "false",
      product.isPublished ? "true" : "false",
    ].map(escapeCsvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function buildProductCsvTemplate(): string {
  return `\uFEFF${PRODUCT_CSV_HEADERS.join(",")}\r\n`;
}
