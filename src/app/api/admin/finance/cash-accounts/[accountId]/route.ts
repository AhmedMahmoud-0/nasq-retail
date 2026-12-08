import { NextResponse, type NextRequest } from "next/server";
import { updateFinanceCashAccount } from "@/modules/accounting/cash-management";
import { parseUpdateFinanceCashAccountInput } from "@/modules/accounting/cash-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ accountId: string }> };
export async function PATCH(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const { accountId } = await context.params;
    const input = parseUpdateFinanceCashAccountInput(await readJsonBody(currentRequest));
    const account = await updateFinanceCashAccount(accountId, input, actor.user.id);
    return NextResponse.json({ data: { account } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
