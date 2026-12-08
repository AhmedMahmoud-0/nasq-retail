import { NextResponse, type NextRequest } from "next/server";
import { addCustomerCartItem } from "@/modules/storefront/cart";
import { parseCartItemInput } from "@/modules/storefront/cart-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const input = parseCartItemInput(await readJsonBody(request));
  const cart = await addCustomerCartItem(session.user.id, input);
  return NextResponse.json({ data: { cart } }, { status: 200, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
