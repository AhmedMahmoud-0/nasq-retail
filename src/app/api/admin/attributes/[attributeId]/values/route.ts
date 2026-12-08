import { NextResponse, type NextRequest } from "next/server";
import { addAttributeValues } from "@/modules/catalog/variant-management";
import { parseAddAttributeValuesInput } from "@/modules/catalog/variant-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ attributeId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { attributeId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const input = parseAddAttributeValuesInput(await readJsonBody(currentRequest));
    const result = await addAttributeValues(attributeId, input, actor.user.id);
    return NextResponse.json({ data: { result } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  })(request);
}
