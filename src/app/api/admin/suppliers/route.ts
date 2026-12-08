import { NextResponse, type NextRequest } from "next/server";
import { createSupplier, listSuppliers } from "@/modules/suppliers/suppliers";
import { parseCreateSupplierInput } from "@/modules/suppliers/validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "suppliers.view");
  const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const pageSize = Number(request.nextUrl.searchParams.get("pageSize") ?? "100");
  const includeInactive = request.nextUrl.searchParams.get("includeInactive") !== "false";
  const data = await listSuppliers({
    search: request.nextUrl.searchParams.get("search") ?? "",
    includeInactive,
    page: Number.isFinite(page) ? page : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 100,
  });
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "suppliers.manage");
  const input = parseCreateSupplierInput(await readJsonBody(request));
  const supplier = await createSupplier(input, actor.user.id);
  return NextResponse.json({ data: { supplier } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
