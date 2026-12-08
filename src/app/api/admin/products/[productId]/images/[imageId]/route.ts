import { NextResponse, type NextRequest } from "next/server";
import { getProductImage, removeProductImage } from "@/modules/catalog/product-management";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ productId: string; imageId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { productId, imageId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    await requireApiPermission(currentRequest.headers, "catalog.manage");
    const image = await getProductImage(productId, imageId, true);
    if (!image?.imageData || !image.imageMimeType) {
      return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const body = new Uint8Array(image.imageData).buffer;
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": image.imageMimeType,
        "Content-Length": String(image.imageData.byteLength),
        "Cache-Control": "private, no-cache, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  })(request);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { productId, imageId } = await context.params;
  return withApiErrorHandling(async (currentRequest) => {
    const actor = await requireApiPermission(currentRequest.headers, "catalog.manage");
    const result = await removeProductImage(productId, imageId, actor.user.id);
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  })(request);
}
