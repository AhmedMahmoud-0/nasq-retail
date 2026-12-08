import { NextResponse, type NextRequest } from "next/server";
import { checkoutPosSale } from "@/modules/pos/pos-sales";
import { parsePosCheckoutInput } from "@/modules/pos/pos-checkout-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "pos.sales.create");
  const input = parsePosCheckoutInput(await readJsonBody(request));
  const sale = await checkoutPosSale(input, actor.user.id);
  return NextResponse.json({ data: { sale } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
