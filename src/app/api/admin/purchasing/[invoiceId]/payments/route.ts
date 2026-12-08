import { NextResponse, type NextRequest } from "next/server";
import { recordPurchasePayment } from "@/modules/purchasing/purchasing";
import { parseCreatePurchasePaymentInput } from "@/modules/purchasing/validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ invoiceId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "purchasing.manage");
    const { invoiceId } = await context.params;
    const input = parseCreatePurchasePaymentInput(await readJsonBody(currentRequest));
    const payment = await recordPurchasePayment(invoiceId, input, actor.user.id);
    return NextResponse.json({ data: { payment } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  })(request);
}
