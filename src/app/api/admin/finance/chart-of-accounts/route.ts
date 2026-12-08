import { NextResponse, type NextRequest } from "next/server";
import { createChartAccount, getChartOfAccountsSetup } from "@/modules/accounting/chart-of-accounts";
import { parseCreateChartAccountInput } from "@/modules/accounting/chart-of-accounts-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const data = await getChartOfAccountsSetup();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const input = parseCreateChartAccountInput(await readJsonBody(request));
  const account = await createChartAccount(input, actor.user.id);
  return NextResponse.json({ data: { account } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
