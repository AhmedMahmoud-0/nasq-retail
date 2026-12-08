import { NextResponse, type NextRequest } from "next/server";
import { getCashManagementSetup, recordCashMovement } from "@/modules/accounting/cash-management";
import { parseCreateCashMovementInput } from "@/modules/accounting/cash-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const setup = await getCashManagementSetup(request.nextUrl.searchParams.get("search") ?? "");
  return NextResponse.json({ data: { movements: setup.movements, accounts: setup.accounts, paymentMethods: setup.paymentMethods, chartAccounts: setup.chartAccounts, currencyCode: setup.currencyCode } }, { headers: { "Cache-Control": "no-store" } });
});
export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const input = parseCreateCashMovementInput(await readJsonBody(request));
  const movement = await recordCashMovement(input, actor.user.id);
  return NextResponse.json({ data: { movement } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
