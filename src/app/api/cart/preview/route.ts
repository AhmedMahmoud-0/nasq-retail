import { NextResponse, type NextRequest } from "next/server";
import { previewGuestCartItems } from "@/modules/storefront/cart";
import { parseCartItemsInput } from "@/modules/storefront/cart-validation";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const items = parseCartItemsInput(await readJsonBody(request));
  const cart = await previewGuestCartItems(items);
  return NextResponse.json({ data: { cart } }, { headers: { "Cache-Control": "no-store" } });
});
