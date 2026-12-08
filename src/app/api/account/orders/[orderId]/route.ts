import { NextResponse, type NextRequest } from "next/server";
import { getCustomerStorefrontOrder } from "@/modules/storefront/order-management";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

function orderIdFromRequest(request: NextRequest) {
  return decodeURIComponent(request.nextUrl.pathname.split("/").filter(Boolean).at(-1) ?? "");
}

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "orders.view.own");
  const order = await getCustomerStorefrontOrder(session.user.id, orderIdFromRequest(request));
  if (!order) return NextResponse.json({ error: { code: "STOREFRONT_ORDER_NOT_FOUND", message: "الطلب المطلوب غير موجود." } }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ data: { order } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
