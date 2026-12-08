import { NextResponse, type NextRequest } from "next/server";
import { getPosProductImage } from "@/modules/pos/pos-catalog";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ productId: string; imageId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling(async (currentRequest) => {
    await requireApiPermission(currentRequest.headers, "pos.access");
    const { productId, imageId } = await context.params;
    const image = await getPosProductImage(productId, imageId);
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
