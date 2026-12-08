import { NextResponse, type NextRequest } from "next/server";
import { updateExpenseCategory } from "@/modules/accounting/expenses";
import { parseUpdateExpenseCategoryInput } from "@/modules/accounting/expense-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ categoryId: string }> };

export const PATCH = async (request: NextRequest, context: RouteContext) => {
  const { categoryId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const input = parseUpdateExpenseCategoryInput(await readJsonBody(currentRequest));
    const category = await updateExpenseCategory(categoryId, input, actor.user.id);
    return NextResponse.json({ data: { category } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
};
