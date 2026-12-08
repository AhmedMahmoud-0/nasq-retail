import { NextResponse, type NextRequest } from "next/server";
import { clearCustomerCart, getCustomerCart } from "@/modules/storefront/cart";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.view.own");
  const cart = await getCustomerCart(session.user.id);
  return NextResponse.json({ data: { cart } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const DELETE = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const cart = await clearCustomerCart(session.user.id);
  return NextResponse.json({ data: { cart } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
