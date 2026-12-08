import { AppError } from "@/server/errors/app-error";

export interface PosCatalogQuery {
  search: string;
  categoryId: string | null;
  page: number;
  barcode: string | null;
}

function reject(message: string, code: string): never {
  throw new AppError(message, { code, statusCode: 400, exposeMessage: true });
}

export function parsePosCatalogQuery(params: URLSearchParams): PosCatalogQuery {
  const rawSearch = params.get("search") ?? "";
  const rawCategoryId = params.get("categoryId") ?? "";
  const rawBarcode = params.get("barcode") ?? "";
  const rawPage = params.get("page") ?? "1";

  const search = rawSearch.trim();
  const categoryId = rawCategoryId.trim() || null;
  const barcode = rawBarcode.trim() || null;

  if (search.length > 100) reject("عبارة البحث يجب ألا تتجاوز 100 حرف.", "POS_SEARCH_TOO_LONG");
  if (categoryId && categoryId.length > 64) reject("معرّف التصنيف غير صالح.", "POS_CATEGORY_ID_INVALID");
  if (barcode && (barcode.length > 64 || !/^[\p{L}\p{N}_-]+$/u.test(barcode))) {
    reject("قيمة الباركود غير صالحة.", "POS_BARCODE_INVALID");
  }
  if (barcode && search) reject("استخدم البحث النصي أو قراءة الباركود، وليس كليهما معًا.", "POS_LOOKUP_AMBIGUOUS");
  if (!/^\d{1,4}$/.test(rawPage)) reject("رقم صفحة النتائج غير صالح.", "POS_PAGE_INVALID");

  const page = Number(rawPage);
  if (!Number.isInteger(page) || page < 1 || page > 1000) {
    reject("رقم صفحة النتائج خارج النطاق المسموح.", "POS_PAGE_INVALID");
  }

  return { search, categoryId: barcode ? null : categoryId, page, barcode };
}
