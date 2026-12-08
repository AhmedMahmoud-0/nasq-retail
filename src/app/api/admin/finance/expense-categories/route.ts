import { NextResponse, type NextRequest } from "next/server";
import { createExpenseCategory, getExpenseManagementSetup } from "@/modules/accounting/expenses";
import { parseCreateExpenseCategoryInput } from "@/modules/accounting/expense-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const setup = await getExpenseManagementSetup();
  return NextResponse.json({ data: { categories: setup.categories, chartAccounts: setup.chartAccounts } }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const input = parseCreateExpenseCategoryInput(await readJsonBody(request));
  const category = await createExpenseCategory(input, actor.user.id);
  return NextResponse.json({ data: { category } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
