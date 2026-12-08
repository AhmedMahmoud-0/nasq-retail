import { NextResponse, type NextRequest } from "next/server";
import { generateProductVariants, getProductVariantManagement } from "@/modules/catalog/variant-management";
import { AppError } from "@/server/errors/app-error";
import { parseGenerateVariantsInput } from "@/modules/catalog/variant-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ productId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { productId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    await requireApiPermission(currentRequest.headers, "catalog.manage");
    const data = await getProductVariantManagement(productId);
    if (!data) throw new AppError("المنتج المطلوب غير موجود.", { code: "PRODUCT_NOT_FOUND", statusCode: 404 });
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { productId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const input = parseGenerateVariantsInput(await readJsonBody(currentRequest));
    const result = await generateProductVariants(productId, input, actor.user.id);
    return NextResponse.json({ data: { result } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  })(request);
}
