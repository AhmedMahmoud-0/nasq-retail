import { NextResponse, type NextRequest } from "next/server";
import { updateCategory } from "@/modules/catalog/category-management";
import { parseUpdateCategoryInput } from "@/modules/catalog/validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ categoryId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { categoryId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const input = parseUpdateCategoryInput(await readJsonBody(currentRequest));
    const category = await updateCategory(categoryId, input, actor.user.id);
    return NextResponse.json({ data: { category } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
