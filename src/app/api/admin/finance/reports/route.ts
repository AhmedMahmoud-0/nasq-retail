import { NextResponse, type NextRequest } from "next/server";
import { FINANCIAL_REPORT_LIMITATIONS, getFinancialReport } from "@/modules/accounting/financial-reports";
import { parseFinancialReportQuery } from "@/modules/accounting/financial-reports-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const dynamic = "force-dynamic";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "finance.view");
  const query = parseFinancialReportQuery(request.nextUrl.searchParams);
  const report = await getFinancialReport(query);
  return NextResponse.json(
    { data: { report, limitations: FINANCIAL_REPORT_LIMITATIONS } },
    { headers: { "Cache-Control": "no-store" } },
  );
});
