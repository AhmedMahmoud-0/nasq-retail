import { AppError } from "@/server/errors/app-error";

export async function readJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new AppError("نوع محتوى الطلب غير مدعوم.", { code: "UNSUPPORTED_MEDIA_TYPE", statusCode: 415 });
  }
  try {
    return await request.json();
  } catch {
    throw new AppError("تعذر قراءة بيانات الطلب.", { code: "INVALID_JSON", statusCode: 400 });
  }
}
