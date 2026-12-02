export interface AppErrorOptions {
  code: string;
  statusCode: number;
  exposeMessage?: boolean;
}

export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly exposeMessage: boolean;

  constructor(message: string, options: AppErrorOptions) {
    super(message);
    this.name = "AppError";
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.exposeMessage = options.exposeMessage ?? true;
  }
}

export interface PublicError {
  statusCode: number;
  body: {
    error: {
      code: string;
      message: string;
      requestId: string;
    };
  };
}

export function toPublicError(error: unknown, requestId: string): PublicError {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.exposeMessage ? error.message : "حدث خطأ غير متوقع.",
          requestId,
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "حدث خطأ غير متوقع. حاول مرة أخرى.",
        requestId,
      },
    },
  };
}
