import { NextResponse, type NextRequest } from "next/server";
import { updateFinancePaymentMethod } from "@/modules/accounting/cash-management";
import { parseUpdateFinancePaymentMethodInput } from "@/modules/accounting/cash-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ methodId: string }> };
export async function PATCH(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const { methodId } = await context.params;
    const input = parseUpdateFinancePaymentMethodInput(await readJsonBody(currentRequest));
    const method = await updateFinancePaymentMethod(methodId, input, actor.user.id);
    return NextResponse.json({ data: { method } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
