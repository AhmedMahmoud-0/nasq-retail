import { NextResponse, type NextRequest } from "next/server";
import { listSuppliers } from "@/modules/suppliers/suppliers";
import { listPurchasingVariants } from "@/modules/purchasing/purchasing";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireApiPermission(request.headers, "purchasing.view");
  const search = request.nextUrl.searchParams.get("search") ?? "";
  const [supplierData, variants] = await Promise.all([
    listSuppliers({ includeInactive: false, page: 1, pageSize: 200 }),
    listPurchasingVariants(search),
  ]);
  return NextResponse.json(
    { data: { suppliers: supplierData.suppliers, variants } },
    { headers: { "Cache-Control": "no-store" } },
  );
});
