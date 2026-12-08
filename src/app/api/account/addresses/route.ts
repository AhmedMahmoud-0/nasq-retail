import { NextResponse, type NextRequest } from "next/server";
import { createCustomerAddress, listCustomerAddresses } from "@/modules/customers/customer-account";
import { parseCustomerAddressInput } from "@/modules/customers/customer-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.view.own");
  const addresses = await listCustomerAddresses(session.user.id);
  return NextResponse.json({ data: { addresses } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const POST = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const input = parseCustomerAddressInput(await readJsonBody(request));
  const address = await createCustomerAddress(session.user.id, input);
  return NextResponse.json({ data: { address } }, { status: 201, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
