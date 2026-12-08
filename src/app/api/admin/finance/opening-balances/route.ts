import { NextResponse, type NextRequest } from "next/server";
import { updateOpeningBalanceEffectiveDate, updateOpeningBalanceLine } from "@/modules/accounting/chart-of-accounts";
import { parseOpeningBalanceDateInput, parseUpdateOpeningBalanceLineInput } from "@/modules/accounting/chart-of-accounts-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export async function PUT(request: NextRequest) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const input = parseUpdateOpeningBalanceLineInput(await readJsonBody(currentRequest));
    const result = await updateOpeningBalanceLine(input, actor.user.id);
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}


export async function PATCH(request: NextRequest) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const input = parseOpeningBalanceDateInput(await readJsonBody(currentRequest));
    const result = await updateOpeningBalanceEffectiveDate(input.effectiveDate, actor.user.id);
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
