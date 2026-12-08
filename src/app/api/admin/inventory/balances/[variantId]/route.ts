import { NextResponse, type NextRequest } from "next/server";
import { updateVariantMinimumQuantity } from "@/modules/inventory/inventory-management";
import { parseUpdateMinimumQuantityInput } from "@/modules/inventory/inventory-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ variantId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { variantId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "inventory.manage");
    const input = parseUpdateMinimumQuantityInput(await readJsonBody(currentRequest));
    const balance = await updateVariantMinimumQuantity(variantId, input, actor.user.id);
    return NextResponse.json({ data: { balance } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
