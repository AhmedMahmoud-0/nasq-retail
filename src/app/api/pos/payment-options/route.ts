import { NextResponse, type NextRequest } from "next/server";
import { getPosCheckoutOptions } from "@/modules/pos/pos-sales";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "pos.sales.create");
  const data = await getPosCheckoutOptions();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
});
