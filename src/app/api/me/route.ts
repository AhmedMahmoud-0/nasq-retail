import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { requireApiSession } from "@/server/auth/session";
import { getUserAccessProfile } from "@/modules/users/authorization";

const handler = async (request: NextRequest) => {
  const session = await requireApiSession(request.headers);
  const access = await getUserAccessProfile(session.user.id);
  const defaultPath = access?.roleKeys.includes("admin")
    ? "/dashboard"
    : access?.roleKeys.includes("cashier")
      ? "/dashboard/pos"
      : access?.roleKeys.includes("customer")
        ? "/account"
        : "/dashboard";

  return NextResponse.json(
    {
      data: {
        user: {
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
          roleKeys: access?.roleKeys ?? [],
          defaultPath,
        },
      },
    },
    { headers: { "Cache-Control": "no-store", Vary: "Cookie" } },
  );
};

export const GET = withApiErrorHandling(handler);
