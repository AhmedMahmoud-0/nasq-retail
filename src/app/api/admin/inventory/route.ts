import { NextResponse, type NextRequest } from "next/server";
import { listPrimaryWarehouseInventory } from "@/modules/inventory/inventory-management";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "inventory.view");
  const data = await listPrimaryWarehouseInventory();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
