import { NextResponse, type NextRequest } from "next/server";
import { listAdminStorefrontOrders } from "@/modules/storefront/order-management";
import { parseStorefrontOrderListQuery } from "@/modules/storefront/order-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "orders.view");
  const query = parseStorefrontOrderListQuery(request.nextUrl.searchParams);
  const data = await listAdminStorefrontOrders(query);
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
