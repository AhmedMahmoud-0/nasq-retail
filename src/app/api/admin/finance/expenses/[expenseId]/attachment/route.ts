import { NextResponse, type NextRequest } from "next/server";
import { getExpenseAttachment } from "@/modules/accounting/expenses";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ expenseId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { expenseId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    await requireApiPermission(currentRequest.headers, "finance.view");
    const attachment = await getExpenseAttachment(expenseId);
    return new NextResponse(attachment.data, {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(attachment.sizeBytes),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  })(request);
}
