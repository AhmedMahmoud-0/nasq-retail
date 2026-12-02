import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { requireApiPermission } from "@/server/auth/session";
import { readJsonBody } from "@/server/http/request-body";
import { getBusinessSettings, updateBusinessSettings } from "@/modules/settings/business-settings";
import { parseBusinessSettingsInput } from "@/modules/settings/validation";

const getHandler = async (request: NextRequest) => {
  await requireApiPermission(request.headers, "settings.manage");
  const data = await getBusinessSettings();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
};

const putHandler = async (request: NextRequest) => {
  const actor = await requireApiPermission(request.headers, "settings.manage");
  const input = parseBusinessSettingsInput(await readJsonBody(request));
  const settings = await updateBusinessSettings(input, actor.user.id);
  return NextResponse.json(
    { data: { settings: { storeName: settings.storeName, currencyCode: settings.currencyCode, timeZone: settings.timeZone, locale: settings.locale, updatedAt: settings.updatedAt.toISOString() } } },
    { headers: { "Cache-Control": "no-store" } },
  );
};

export const GET = withApiErrorHandling(getHandler);
export const PUT = withApiErrorHandling(putHandler);
