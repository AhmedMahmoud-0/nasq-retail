import { NextResponse, type NextRequest } from "next/server";
import {
  removeCategoryImage,
  updateCategoryImage,
} from "@/modules/catalog/category-management";
import {
  CATEGORY_IMAGE_MAX_BYTES,
  detectCategoryImageMimeType,
} from "@/modules/catalog/image-validation";
import { AppError } from "@/server/errors/app-error";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ categoryId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { categoryId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const contentLength = Number(currentRequest.headers.get("content-length") ?? "0");
    if (contentLength > CATEGORY_IMAGE_MAX_BYTES + 64 * 1024) {
      throw new AppError("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.", {
        code: "CATEGORY_IMAGE_SIZE_INVALID",
        statusCode: 400,
      });
    }

    let formData: FormData;
    try {
      formData = await currentRequest.formData();
    } catch {
      throw new AppError("تعذر قراءة ملف الصورة المرفق.", { code: "INVALID_IMAGE_UPLOAD", statusCode: 400 });
    }

    const file = formData.get("image");
    if (!(file instanceof File)) {
      throw new AppError("اختر صورة للتصنيف أولًا.", { code: "CATEGORY_IMAGE_REQUIRED", statusCode: 400 });
    }
    if (file.size < 1 || file.size > CATEGORY_IMAGE_MAX_BYTES) {
      throw new AppError("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.", { code: "CATEGORY_IMAGE_SIZE_INVALID", statusCode: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = detectCategoryImageMimeType(bytes);
    if (!mimeType) {
      throw new AppError("صيغة الصورة غير مدعومة. استخدم PNG أو JPEG أو WebP.", {
        code: "CATEGORY_IMAGE_TYPE_INVALID",
        statusCode: 400,
      });
    }

    const result = await updateCategoryImage(categoryId, bytes, mimeType, actor.user.id);
    return NextResponse.json(
      { data: { imageUrl: `/api/catalog/categories/${categoryId}/image?v=${result.imageVersion}` } },
      { headers: { "Cache-Control": "no-store" } },
    );
  })(request);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { categoryId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const result = await removeCategoryImage(categoryId, actor.user.id);
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
