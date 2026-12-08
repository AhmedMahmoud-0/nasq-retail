import { NextResponse, type NextRequest } from "next/server";
import { getProductImage } from "@/modules/catalog/product-management";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ productId: string; imageId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { productId, imageId } = await context.params;
  return withApiErrorHandling(async () => {
    const image = await getProductImage(productId, imageId);
    if (!image?.imageData || !image.imageMimeType) {
      return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const body = new Uint8Array(image.imageData).buffer;
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": image.imageMimeType,
        "Content-Length": String(image.imageData.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  })(request);
}
