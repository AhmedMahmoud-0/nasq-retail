import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { requireApiPermission } from "@/server/auth/session";
import { readJsonBody } from "@/server/http/request-body";
import { parseCreateManagedUserInput } from "@/modules/users/validation";
import { createManagedUser, listManagedUsers } from "@/modules/users/user-management";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "users.view");
  const pageValue = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const pageSizeValue = Number(request.nextUrl.searchParams.get("pageSize") ?? "25");
  const page = Number.isInteger(pageValue) ? Math.max(1, pageValue) : 1;
  const pageSize = Number.isInteger(pageSizeValue) ? Math.min(50, Math.max(1, pageSizeValue)) : 25;
  const data = await listManagedUsers(page, pageSize);
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "users.manage");
  const input = parseCreateManagedUserInput(await readJsonBody(request));
  const user = await createManagedUser(input, actor.user.id);
  return NextResponse.json({ data: { user } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
