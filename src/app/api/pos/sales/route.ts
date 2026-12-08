import { NextResponse, type NextRequest } from "next/server";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { listPosSalesHistory } from "@/modules/pos/pos-sales-history";
import { parsePosSalesHistoryQuery } from "@/modules/pos/pos-sales-history-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "pos.sales.view");
  const access = await getUserAccessProfile(actor.user.id);
  const query = parsePosSalesHistoryQuery(request.nextUrl.searchParams);
  const data = await listPosSalesHistory(query, actor.user.id, access?.roleKeys.includes("admin") ?? false);
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
});
