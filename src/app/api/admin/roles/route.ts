import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { requireApiPermission } from "@/server/auth/session";
import { listRoleMatrix } from "@/modules/users/user-management";

const handler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "roles.view");
  const roles = await listRoleMatrix();
  return NextResponse.json({ data: { roles } }, { headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(handler);
