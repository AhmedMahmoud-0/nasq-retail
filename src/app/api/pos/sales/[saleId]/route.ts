import { NextResponse, type NextRequest } from "next/server";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { AppError } from "@/server/errors/app-error";
import { getPosSaleDetails } from "@/modules/pos/pos-sales-history";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ saleId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "pos.sales.view");
    const access = await getUserAccessProfile(actor.user.id);
    const { saleId } = await context.params;
    if (!saleId.trim() || saleId.length > 128) {
      throw new AppError("معرّف عملية البيع غير صالح.", { code: "POS_SALE_ID_INVALID", statusCode: 400, exposeMessage: true });
    }
    const data = await getPosSaleDetails(saleId, actor.user.id, access?.roleKeys.includes("admin") ?? false);
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
