import { NextResponse, type NextRequest } from "next/server";
import { closePosCashierSession } from "@/modules/pos/pos-sessions";
import { parsePosSessionCloseInput } from "@/modules/pos/pos-session-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "pos.shifts.manage");
  const input = parsePosSessionCloseInput(await readJsonBody(request));
  const session = await closePosCashierSession(input, actor.user.id);
  return NextResponse.json({ data: { session } }, { headers: { "Cache-Control": "no-store" } });
});
