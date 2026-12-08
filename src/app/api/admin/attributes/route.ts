import { NextResponse, type NextRequest } from "next/server";
import { createAttribute, listAttributes } from "@/modules/catalog/variant-management";
import { parseCreateAttributeInput } from "@/modules/catalog/variant-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "catalog.manage");
  const attributes = await listAttributes();
  return NextResponse.json({ data: { attributes } }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "catalog.manage");
  const input = parseCreateAttributeInput(await readJsonBody(request));
  const attribute = await createAttribute(input, actor.user.id);
  return NextResponse.json({ data: { attribute } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
