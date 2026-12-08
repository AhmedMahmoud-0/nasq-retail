import { NextResponse, type NextRequest } from "next/server";
import { getSupplierDetails, updateSupplier } from "@/modules/suppliers/suppliers";
import { parseUpdateSupplierInput } from "@/modules/suppliers/validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ supplierId: string }> };

const getHandler = async (request: NextRequest, context: RouteContext) => {
  await requireApiPermission(request.headers, "suppliers.view");
  const { supplierId } = await context.params;
  const data = await getSupplierDetails(supplierId);
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
};

export async function GET(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling((currentRequest) => getHandler(currentRequest, context))(request);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "suppliers.manage");
    const { supplierId } = await context.params;
    const input = parseUpdateSupplierInput(await readJsonBody(currentRequest));
    const supplier = await updateSupplier(supplierId, input, actor.user.id);
    return NextResponse.json({ data: { supplier } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
