import { NextResponse, type NextRequest } from "next/server";
import { getPurchaseInvoiceDetails } from "@/modules/purchasing/purchasing";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ invoiceId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    await requireApiPermission(currentRequest.headers, "purchasing.view");
    const { invoiceId } = await context.params;
    const data = await getPurchaseInvoiceDetails(invoiceId);
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
