import { NextResponse, type NextRequest } from "next/server";
import { openPosCashierSession } from "@/modules/pos/pos-sessions";
import { parsePosSessionOpenInput } from "@/modules/pos/pos-session-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "pos.shifts.manage");
  const input = parsePosSessionOpenInput(await readJsonBody(request));
  const session = await openPosCashierSession(input, actor.user.id);
  return NextResponse.json({ data: { session } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
