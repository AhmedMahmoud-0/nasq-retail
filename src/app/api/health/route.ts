import { NextResponse } from "next/server";
import { AppError } from "@/server/errors/app-error";
import { withApiErrorHandling } from "@/server/errors/api-handler";
import { checkPrismaConnection } from "@/server/db/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApiErrorHandling(async () => {
  try {
    await checkPrismaConnection();
  } catch {
    throw new AppError("قاعدة البيانات غير متاحة حاليًا.", {
      code: "DATABASE_UNAVAILABLE",
      statusCode: 503,
      exposeMessage: true,
    });
  }

  return NextResponse.json({
    status: "ok",
    application: "nasq-retail",
    database: "connected",
  });
});
