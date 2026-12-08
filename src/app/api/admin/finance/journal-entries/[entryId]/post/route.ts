import { NextResponse, type NextRequest } from "next/server";
import { postJournalEntry } from "@/modules/accounting/journal-entries";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ entryId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const { entryId } = await context.params;
    const entry = await postJournalEntry(entryId, actor.user.id);
    return NextResponse.json({ data: { entry } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
