import { NextResponse, type NextRequest } from "next/server";
import { deleteCustomerAddress, updateCustomerAddress } from "@/modules/customers/customer-account";
import { parseCustomerAddressInput } from "@/modules/customers/customer-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

function getAddressId(request: NextRequest) {
  return decodeURIComponent(request.nextUrl.pathname.split("/").filter(Boolean).at(-1) ?? "");
}

export const PATCH = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const address = await updateCustomerAddress(session.user.id, getAddressId(request), parseCustomerAddressInput(await readJsonBody(request)));
  return NextResponse.json({ data: { address } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const DELETE = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const result = await deleteCustomerAddress(session.user.id, getAddressId(request));
  return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
