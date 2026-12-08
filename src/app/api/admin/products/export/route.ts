import { NextResponse, type NextRequest } from "next/server";
import { buildProductCsvTemplate } from "@/modules/catalog/product-csv";
import { exportProductsCsv } from "@/modules/catalog/product-management";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "catalog.manage");
  const isTemplate = request.nextUrl.searchParams.get("template") === "1";
  const csv = isTemplate ? buildProductCsvTemplate() : await exportProductsCsv();
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nasq-products${isTemplate ? "-template" : ""}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
};

export const GET = withApiErrorHandling(getHandler);
