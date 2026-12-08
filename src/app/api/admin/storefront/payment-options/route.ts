import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";
import { listStorefrontPaymentOptions, setStorefrontPaymentOptionActive } from "@/modules/storefront/checkout";
import { parseStorefrontPaymentOptionToggle } from "@/modules/storefront/checkout-settings-validation";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "settings.manage");
  const options = await listStorefrontPaymentOptions();
  return NextResponse.json({ data: { options } }, { headers: { "Cache-Control": "no-store" } });
});

export const PUT = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "settings.manage");
  const input = parseStorefrontPaymentOptionToggle(await readJsonBody(request));
  const option = await setStorefrontPaymentOptionActive(input.code, input.isActive, actor.user.id);
  return NextResponse.json({ data: { option } }, { headers: { "Cache-Control": "no-store" } });
});
