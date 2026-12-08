import { NextResponse, type NextRequest } from "next/server";
import { createFinanceCashAccount, getCashManagementSetup } from "@/modules/accounting/cash-management";
import { parseCreateFinanceCashAccountInput } from "@/modules/accounting/cash-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const setup = await getCashManagementSetup();
  return NextResponse.json({ data: { accounts: setup.accounts, chartAccounts: setup.chartAccounts, currencyCode: setup.currencyCode } }, { headers: { "Cache-Control": "no-store" } });
});
export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const input = parseCreateFinanceCashAccountInput(await readJsonBody(request));
  const account = await createFinanceCashAccount(input, actor.user.id);
  return NextResponse.json({ data: { account } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
