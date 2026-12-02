import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { AppError } from "@/server/errors/app-error";
import { requireApiPermission } from "@/server/auth/session";
import { readJsonBody } from "@/server/http/request-body";
import { parseRoleKeysInput } from "@/modules/users/validation";
import { replaceUserRoles } from "@/modules/users/user-management";

const handler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "roles.manage");
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  const userId = segments.at(-2);
  if (!userId) throw new AppError("معرّف المستخدم مطلوب.", { code: "USER_ID_REQUIRED", statusCode: 400 });
  const roleKeys = parseRoleKeysInput(await readJsonBody(request));
  const user = await replaceUserRoles(userId, actor.user.id, roleKeys);
  const roles = user.userRoles.map((assignment) => assignment.role);
  return NextResponse.json({ data: { user: { id: user.id, name: user.name, email: user.email, isActive: user.isActive, roles } } }, { headers: { "Cache-Control": "no-store" } });
};

export const PUT = withApiErrorHandling(handler);
