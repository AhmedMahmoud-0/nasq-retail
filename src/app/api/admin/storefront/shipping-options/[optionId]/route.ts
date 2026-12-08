import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";
import {
  deleteStorefrontShippingOption,
  updateStorefrontShippingOption,
} from "@/modules/storefront/checkout";
import { parseUpdateStorefrontShippingOptionInput } from "@/modules/storefront/checkout-settings-validation";

type RouteContext = { params: Promise<{ optionId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { optionId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "settings.manage");
    const input = parseUpdateStorefrontShippingOptionInput(await readJsonBody(currentRequest));
    const option = await updateStorefrontShippingOption(optionId, input, actor.user.id);
    return NextResponse.json({ data: { option } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { optionId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "settings.manage");
    const result = await deleteStorefrontShippingOption(optionId, actor.user.id);
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
