import { NextResponse, type NextRequest } from "next/server";
import { updateProductVariant } from "@/modules/catalog/variant-management";
import { parseUpdateProductVariantInput } from "@/modules/catalog/variant-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ productId: string; variantId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { productId, variantId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const input = parseUpdateProductVariantInput(await readJsonBody(currentRequest));
    const variant = await updateProductVariant(productId, variantId, input, actor.user.id);
    return NextResponse.json({ data: { variant } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
