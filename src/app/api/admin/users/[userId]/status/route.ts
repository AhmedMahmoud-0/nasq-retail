import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { AppError } from "@/server/errors/app-error";
import { requireApiPermission } from "@/server/auth/session";
import { readJsonBody } from "@/server/http/request-body";
import { parseActiveStatusInput } from "@/modules/users/validation";
import { setManagedUserStatus } from "@/modules/users/user-management";

const handler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "users.manage");
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  const userId = segments.at(-2);
  if (!userId) throw new AppError("معرّف المستخدم مطلوب.", { code: "USER_ID_REQUIRED", statusCode: 400 });
  const isActive = parseActiveStatusInput(await readJsonBody(request));
  const user = await setManagedUserStatus(userId, actor.user.id, isActive);
  return NextResponse.json({ data: { user } }, { headers: { "Cache-Control": "no-store" } });
};

export const PATCH = withApiErrorHandling(handler);
