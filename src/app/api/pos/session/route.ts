import { NextResponse, type NextRequest } from "next/server";
import { getPosCashierSessionData } from "@/modules/pos/pos-sessions";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "pos.access");
  const data = await getPosCashierSessionData(actor.user.id);
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
});
