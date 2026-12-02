import { describe, expect, it } from "vitest";
import { AppError, toPublicError } from "@/server/errors/app-error";

describe("foundation error contract", () => {
  it("returns a stable API error shape", () => {
    const response = toPublicError(
      new AppError("غير مسموح.", { code: "FORBIDDEN", statusCode: 403 }),
      "req-test",
    );

    expect(response.body.error).toMatchObject({
      code: "FORBIDDEN",
      message: "غير مسموح.",
      requestId: "req-test",
    });
    expect(response.statusCode).toBe(403);
  });

  it("does not expose unexpected internal errors", () => {
    const response = toPublicError(new Error("internal detail"), "req-test");
    expect(response.statusCode).toBe(500);
    expect(response.body.error.message).not.toContain("internal detail");
  });
});
