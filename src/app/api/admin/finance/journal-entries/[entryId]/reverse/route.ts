import { NextResponse, type NextRequest } from "next/server";
import { reverseJournalEntry } from "@/modules/accounting/journal-entries";
import { parseReverseJournalEntryInput } from "@/modules/accounting/journal-entry-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ entryId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const { entryId } = await context.params;
    const input = parseReverseJournalEntryInput(await readJsonBody(currentRequest));
    const result = await reverseJournalEntry(entryId, input.reason, actor.user.id);
    return NextResponse.json({ data: { result } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
