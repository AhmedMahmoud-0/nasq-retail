import { NextResponse, type NextRequest } from "next/server";
import { createFinancePaymentMethod, getCashManagementSetup } from "@/modules/accounting/cash-management";
import { parseCreateFinancePaymentMethodInput } from "@/modules/accounting/cash-management-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const setup = await getCashManagementSetup();
  return NextResponse.json({ data: { paymentMethods: setup.paymentMethods } }, { headers: { "Cache-Control": "no-store" } });
});
export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const input = parseCreateFinancePaymentMethodInput(await readJsonBody(request));
  const method = await createFinancePaymentMethod(input, actor.user.id);
  return NextResponse.json({ data: { method } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
