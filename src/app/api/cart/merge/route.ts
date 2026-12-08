import { NextResponse, type NextRequest } from "next/server";
import { mergeCustomerCartItems } from "@/modules/storefront/cart";
import { parseCartItemsInput } from "@/modules/storefront/cart-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const items = parseCartItemsInput(await readJsonBody(request));
  const result = await mergeCustomerCartItems(session.user.id, items);
  return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
