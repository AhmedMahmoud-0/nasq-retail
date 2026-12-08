import { NextResponse, type NextRequest } from "next/server";
import { reverseStockMovement } from "@/modules/inventory/stock-movements";
import { parseReverseStockMovementInput } from "@/modules/inventory/stock-movement-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

type RouteContext = { params: Promise<{ movementId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { movementId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "inventory.manage");
    const input = parseReverseStockMovementInput(await readJsonBody(currentRequest));
    const result = await reverseStockMovement(movementId, input.reason, actor.user.id);
    return NextResponse.json({ data: result }, { status: 201, headers: { "Cache-Control": "no-store" } });
  })(request);
}
