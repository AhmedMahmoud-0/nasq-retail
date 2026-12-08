import { NextResponse, type NextRequest } from "next/server";
import { importProductsCsv } from "@/modules/catalog/product-management";
import { PRODUCT_CSV_MAX_BYTES } from "@/modules/catalog/product-csv";
import { AppError } from "@/server/errors/app-error";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "catalog.manage");
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > PRODUCT_CSV_MAX_BYTES + 64 * 1024) {
    throw new AppError("حجم ملف CSV يجب ألا يتجاوز 5 ميجابايت.", { code: "PRODUCT_CSV_TOO_LARGE", statusCode: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new AppError("تعذر قراءة ملف CSV المرفق.", { code: "PRODUCT_CSV_UPLOAD_INVALID", statusCode: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new AppError("اختر ملف CSV للاستيراد.", { code: "PRODUCT_CSV_REQUIRED", statusCode: 400 });
  }
  if (file.size < 1) {
    throw new AppError("ملف CSV فارغ.", { code: "PRODUCT_CSV_EMPTY", statusCode: 400 });
  }
  if (file.size > PRODUCT_CSV_MAX_BYTES) {
    throw new AppError("حجم ملف CSV يجب ألا يتجاوز 5 ميجابايت.", { code: "PRODUCT_CSV_TOO_LARGE", statusCode: 413 });
  }
  if (!file.name.toLocaleLowerCase("en-US").endsWith(".csv")) {
    throw new AppError("امتداد الملف يجب أن يكون .csv.", { code: "PRODUCT_CSV_EXTENSION_INVALID", statusCode: 400 });
  }

  let csv: string;
  try {
    csv = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new AppError("ترميز الملف غير صحيح. احفظ CSV بترميز UTF-8 ثم أعد المحاولة.", {
      code: "PRODUCT_CSV_ENCODING_INVALID",
      statusCode: 400,
    });
  }

  const result = await importProductsCsv(csv, actor.user.id);
  return NextResponse.json({ data: { result } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const POST = withApiErrorHandling(postHandler);
