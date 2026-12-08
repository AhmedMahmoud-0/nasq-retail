import { NextResponse, type NextRequest } from "next/server";
import { createPurchaseInvoice, listPurchaseInvoices } from "@/modules/purchasing/purchasing";
import { parseCreatePurchaseInvoiceInput } from "@/modules/purchasing/validation";
import { requireApiPermission } from "@/server/auth/session";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { readJsonBody } from "@/server/http/request-body";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "purchasing.view");
  const invoices = await listPurchaseInvoices(request.nextUrl.searchParams.get("search") ?? "");
  return NextResponse.json({ data: { invoices } }, { headers: { "Cache-Control": "no-store" } });
};

const postHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "purchasing.manage");
  const input = parseCreatePurchaseInvoiceInput(await readJsonBody(request));
  const invoice = await createPurchaseInvoice(input, actor.user.id);
  return NextResponse.json({ data: { invoice } }, { status: 201, headers: { "Cache-Control": "no-store" } });
};

export const GET = withApiErrorHandling(getHandler);
export const POST = withApiErrorHandling(postHandler);
