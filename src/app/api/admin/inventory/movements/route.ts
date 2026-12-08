import { NextResponse, type NextRequest } from "next/server";
import { createStockMovement, listPrimaryWarehouseStockMovements } from "@/modules/inventory/stock-movements";
import { parseCreateStockMovementInput } from "@/modules/inventory/stock-movement-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "inventory.view");
  const movements = await listPrimaryWarehouseStockMovements();
  return NextResponse.json({ data: { movements } }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "inventory.manage");
  const input = parseCreateStockMovementInput(await readJsonBody(request));
  const result = await createStockMovement(input, actor.user.id);
  return NextResponse.json({ data: result }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
