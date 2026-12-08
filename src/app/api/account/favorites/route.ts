import { NextResponse, type NextRequest } from "next/server";
import { addCustomerFavorite, listCustomerFavorites } from "@/modules/customers/customer-account";
import { parseFavoriteProductInput } from "@/modules/customers/customer-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.view.own");
  const favorites = await listCustomerFavorites(session.user.id);
  return NextResponse.json({ data: { favorites } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const { productId } = parseFavoriteProductInput(await readJsonBody(request));
  const favorite = await addCustomerFavorite(session.user.id, productId);
  return NextResponse.json({ data: { favorite } }, { status: 201, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
