import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { AppError, toPublicError } from "@/server/errors/app-error";
import { logger } from "@/server/logging/logger";

type ApiHandler = (request: NextRequest) => Promise<NextResponse>;

export function withApiErrorHandling(handler: ApiHandler): ApiHandler {
  return async (request: NextRequest) => {
    const requestId = randomUUID();

    try {
      const response = await handler(request);
      response.headers.set("x-request-id", requestId);
      return response;
    } catch (error: unknown) {
      const publicError = toPublicError(error, requestId);
      const context = {
        requestId,
        path: request.nextUrl.pathname,
        method: request.method,
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorCode: error instanceof AppError ? error.code : "INTERNAL_SERVER_ERROR",
      };

      if (publicError.statusCode >= 500) {
        logger.error("API request failed", context);
      } else {
        logger.warn("API request rejected", context);
      }

      return NextResponse.json(publicError.body, {
        status: publicError.statusCode,
        headers: { "x-request-id": requestId, "Cache-Control": "no-store" },
      });
    }
  };
}
