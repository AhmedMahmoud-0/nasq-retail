import { NextResponse, type NextRequest } from "next/server";
import { getPosCatalog } from "@/modules/pos/pos-catalog";
import { parsePosCatalogQuery } from "@/modules/pos/pos-catalog-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "pos.access");
  const query = parsePosCatalogQuery(request.nextUrl.searchParams);
  const data = await getPosCatalog(query);
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
});
