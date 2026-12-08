import { NextResponse, type NextRequest } from "next/server";
import { trackGuestStorefrontOrder } from "@/modules/storefront/order-management";
import { parseGuestOrderTrackingInput } from "@/modules/storefront/order-management-validation";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const input = parseGuestOrderTrackingInput(await readJsonBody(request));
  const order = await trackGuestStorefrontOrder(input.orderNumber, input.phone);
  return NextResponse.json({ data: { order } }, { headers: { "Cache-Control": "no-store" } });
});
