import { NextResponse, type NextRequest } from "next/server";
import { createJournalEntryDraft, getJournalEntries } from "@/modules/accounting/journal-entries";
import { parseJournalEntryDraftInput } from "@/modules/accounting/journal-entry-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const entries = await getJournalEntries(request.nextUrl.searchParams.get("search") ?? "");
  return NextResponse.json({ data: { entries } }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "finance.manage");
  const input = parseJournalEntryDraftInput(await readJsonBody(request));
  const entry = await createJournalEntryDraft(input, actor.user.id);
  return NextResponse.json({ data: { entry } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
