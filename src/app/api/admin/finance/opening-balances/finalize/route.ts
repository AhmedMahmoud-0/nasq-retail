import { NextResponse, type NextRequest } from "next/server";
import { finalizeOpeningBalances } from "@/modules/accounting/chart-of-accounts";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export async function POST(request: NextRequest) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const result = await finalizeOpeningBalances(actor.user.id);
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
