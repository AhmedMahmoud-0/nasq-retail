import { NextResponse, type NextRequest } from "next/server";
import { approvePurchaseInvoice } from "@/modules/purchasing/purchasing";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ invoiceId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "purchasing.manage");
    const { invoiceId } = await context.params;
    const result = await approvePurchaseInvoice(invoiceId, actor.user.id);
    return NextResponse.json({ data: { result } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
