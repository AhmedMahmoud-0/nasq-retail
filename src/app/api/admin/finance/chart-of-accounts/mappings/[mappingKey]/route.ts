import { NextResponse, type NextRequest } from "next/server";
import { updateSystemAccountMapping } from "@/modules/accounting/chart-of-accounts";
import { parseSystemAccountKey, parseSystemAccountMappingInput } from "@/modules/accounting/chart-of-accounts-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ mappingKey: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const { mappingKey } = await context.params;
    const key = parseSystemAccountKey(mappingKey);
    const input = parseSystemAccountMappingInput(await readJsonBody(currentRequest));
    const mapping = await updateSystemAccountMapping(key, input.chartAccountId, actor.user.id);
    return NextResponse.json({ data: { mapping } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
