import { NextResponse, type NextRequest } from "next/server";
import { createProduct, listProducts } from "@/modules/catalog/product-management";
import { parseCreateProductInput } from "@/modules/catalog/product-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "catalog.manage");
  const products = await listProducts(true);
  return NextResponse.json({ data: { products } }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "catalog.manage");
  const input = parseCreateProductInput(await readJsonBody(request));
  const product = await createProduct(input, actor.user.id);
  return NextResponse.json({ data: { product } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
