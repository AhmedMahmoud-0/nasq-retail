import { NextResponse, type NextRequest } from "next/server";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { placeStorefrontOrder } from "@/modules/storefront/checkout";
import { parseStorefrontCheckoutInput } from "@/modules/storefront/checkout-validation";
import { getCurrentSession } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const input = parseStorefrontCheckoutInput(await readJsonBody(request));
  const session = await getCurrentSession();
  let customerUserId: string | null = null;
  if (session) {
    const access = await getUserAccessProfile(session.user.id);
    if (access?.roleKeys.includes("customer") && access.permissions.has("profile.manage.own")) {
      customerUserId = session.user.id;
    }
  }
  const order = await placeStorefrontOrder(input, customerUserId);
  return NextResponse.json({ data: { order } }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
