import { NextResponse, type NextRequest } from "next/server";
import { getCategoryImage } from "@/modules/catalog/category-management";
import { withApiErrorHandling } from "@/server/errors/api-handler";

type RouteContext = { params: Promise<{ categoryId: string }> };

const getHandler = async (request: NextRequest, context: RouteContext) => {
  const { categoryId } = await context.params;
  const image = await getCategoryImage(categoryId);

  if (!image?.imageData || !image.imageMimeType) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const body = new Uint8Array(image.imageData).buffer;
  const hasVersion = request.nextUrl.searchParams.has("v");
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": image.imageMimeType,
      "Content-Length": String(image.imageData.byteLength),
      "Cache-Control": hasVersion ? "public, max-age=31536000, immutable" : "no-cache, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
};

export async function GET(request: NextRequest, context: RouteContext) {
  return withApiErrorHandling((currentRequest) => getHandler(currentRequest, context))(request);
}
