import { NextResponse, type NextRequest } from "next/server";
import { listCustomerStorefrontOrders } from "@/modules/storefront/order-management";
import { parseStorefrontOrderListQuery } from "@/modules/storefront/order-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "orders.view.own");
  const query = parseStorefrontOrderListQuery(request.nextUrl.searchParams);
  const data = await listCustomerStorefrontOrders(session.user.id, query.page, Math.min(query.pageSize, 20));
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
