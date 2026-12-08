import { NextResponse, type NextRequest } from "next/server";
import { getAdminStorefrontOrder, updateAdminStorefrontOrderStatus } from "@/modules/storefront/order-management";
import { parseUpdateStorefrontOrderStatusInput } from "@/modules/storefront/order-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { requireUserPermission } from "@/modules/users/authorization";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

function orderIdFromRequest(request: NextRequest) {
  return decodeURIComponent(request.nextUrl.pathname.split("/").filter(Boolean).at(-1) ?? "");
}

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "orders.view");
  const order = await getAdminStorefrontOrder(orderIdFromRequest(request));
  if (!order) return NextResponse.json({ error: { code: "STOREFRONT_ORDER_NOT_FOUND", message: "الطلب المطلوب غير موجود." } }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ data: { order } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const PATCH = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "orders.view");
  await requireUserPermission(actor.user.id, "orders.manage");
  const input = parseUpdateStorefrontOrderStatusInput(await readJsonBody(request));
  const order = await updateAdminStorefrontOrderStatus(orderIdFromRequest(request), input, actor.user.id);
  return NextResponse.json({ data: { order } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
