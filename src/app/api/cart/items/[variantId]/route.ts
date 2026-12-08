import { NextResponse, type NextRequest } from "next/server";
import { removeCustomerCartItem, updateCustomerCartItem } from "@/modules/storefront/cart";
import { parseCartQuantityInput } from "@/modules/storefront/cart-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

function getVariantId(request: NextRequest) {
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  const itemsIndex = segments.indexOf("items");
  const encodedVariantId = itemsIndex >= 0 ? segments[itemsIndex + 1] : undefined;
  return encodedVariantId ? decodeURIComponent(encodedVariantId) : "";
}

export const PATCH = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const variantId = getVariantId(request);
  const { quantity } = parseCartQuantityInput(await readJsonBody(request));
  const cart = await updateCustomerCartItem(session.user.id, variantId, quantity);
  return NextResponse.json({ data: { cart } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const DELETE = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const variantId = getVariantId(request);
  const cart = await removeCustomerCartItem(session.user.id, variantId);
  return NextResponse.json({ data: { cart } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
