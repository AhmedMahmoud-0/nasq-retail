import { NextResponse, type NextRequest } from "next/server";
import { isCustomerFavorite, removeCustomerFavorite } from "@/modules/customers/customer-account";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.view.own");
  const productId = decodeURIComponent(request.nextUrl.pathname.split("/").filter(Boolean).slice(-1)[0] ?? "");
  const saved = await isCustomerFavorite(session.user.id, productId);
  return NextResponse.json({ data: { saved } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const DELETE = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const productId = decodeURIComponent(request.nextUrl.pathname.split("/").filter(Boolean).slice(-1)[0] ?? "");
  const result = await removeCustomerFavorite(session.user.id, productId);
  return NextResponse.json({ data: { favorite: result } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
