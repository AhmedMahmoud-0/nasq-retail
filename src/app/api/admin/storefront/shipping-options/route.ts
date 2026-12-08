import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";
import {
  createStorefrontShippingOption,
  listStorefrontShippingOptions,
} from "@/modules/storefront/checkout";
import { parseCreateStorefrontShippingOptionInput } from "@/modules/storefront/checkout-settings-validation";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "settings.manage");
  const options = await listStorefrontShippingOptions(true);
  return NextResponse.json({ data: { options } }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "settings.manage");
  const input = parseCreateStorefrontShippingOptionInput(await readJsonBody(request));
  const option = await createStorefrontShippingOption(input, actor.user.id);
  return NextResponse.json({ data: { option } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
