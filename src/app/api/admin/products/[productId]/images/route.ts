import { NextResponse, type NextRequest } from "next/server";
import { addProductImage } from "@/modules/catalog/product-management";
import {
  detectProductImageMimeType,
  PRODUCT_IMAGE_MAX_BYTES,
} from "@/modules/catalog/product-image-validation";
import { AppError } from "@/server/errors/app-error";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ productId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { productId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const contentLength = Number(currentRequest.headers.get("content-length") ?? "0");
    if (contentLength > PRODUCT_IMAGE_MAX_BYTES + 64 * 1024) {
      throw new AppError("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.", {
        code: "PRODUCT_IMAGE_SIZE_INVALID",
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
      throw new AppError("اختر صورة للمنتج أولًا.", { code: "PRODUCT_IMAGE_REQUIRED", statusCode: 400 });
    }
    if (file.size < 1 || file.size > PRODUCT_IMAGE_MAX_BYTES) {
      throw new AppError("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.", { code: "PRODUCT_IMAGE_SIZE_INVALID", statusCode: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = detectProductImageMimeType(bytes);
    if (!mimeType) {
      throw new AppError("صيغة الصورة غير مدعومة. استخدم PNG أو JPEG أو WebP.", {
        code: "PRODUCT_IMAGE_TYPE_INVALID",
        statusCode: 400,
      });
    }

    const result = await addProductImage(productId, bytes, mimeType, actor.user.id);
    return NextResponse.json(
      { data: { imageUrl: `/api/admin/products/${productId}/images/${result.id}`, id: result.id } },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  })(request);
}
