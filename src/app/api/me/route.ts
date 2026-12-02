import { NextResponse, type NextRequest } from "next/server";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { requireApiSession } from "@/server/auth/session";

const handler = async (request: NextRequest) => {
  const session = await requireApiSession(request.headers);

  return NextResponse.json(
    {
      data: {
        user: {
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
        },
      },
    },
    { headers: { "Cache-Control": "no-store", Vary: "Cookie" } },
  );
};

export const GET = withApiErrorHandling(handler);
