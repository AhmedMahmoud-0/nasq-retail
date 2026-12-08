import { NextResponse, type NextRequest } from "next/server";
import { updateProduct } from "@/modules/catalog/product-management";
import { parseUpdateProductInput } from "@/modules/catalog/product-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ productId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { productId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const input = parseUpdateProductInput(await readJsonBody(currentRequest));
    const product = await updateProduct(productId, input, actor.user.id);
    return NextResponse.json({ data: { product } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
