import { NextResponse, type NextRequest } from "next/server";
import { updateJournalEntryDraft } from "@/modules/accounting/journal-entries";
import { parseJournalEntryDraftInput } from "@/modules/accounting/journal-entry-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ entryId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "finance.manage");
    const { entryId } = await context.params;
    const input = parseJournalEntryDraftInput(await readJsonBody(currentRequest));
    const entry = await updateJournalEntryDraft(entryId, input, actor.user.id);
    return NextResponse.json({ data: { entry } }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
