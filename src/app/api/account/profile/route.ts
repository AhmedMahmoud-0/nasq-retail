import { NextResponse, type NextRequest } from "next/server";
import { getCustomerAccount, updateCustomerProfile } from "@/modules/customers/customer-account";
import { parseCustomerProfileInput } from "@/modules/customers/customer-validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.view.own");
  const account = await getCustomerAccount(session.user.id);
  return NextResponse.json({ data: { account } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});

export const PATCH = withApiErrorHandling(async (request: NextRequest) => {
  const session = await requireApiPermission(request.headers, "profile.manage.own");
  const input = parseCustomerProfileInput(await readJsonBody(request));
  const account = await updateCustomerProfile(session.user.id, input);
  return NextResponse.json({ data: { account } }, { headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
});
