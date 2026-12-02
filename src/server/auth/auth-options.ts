import "dotenv/config";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import type { PrismaClient } from "../../generated/prisma/client";

export function createAuthOptions(
  prisma: PrismaClient,
  disableSignUp: boolean,
  autoSignIn = true,
) {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  const baseURL = process.env.BETTER_AUTH_URL?.trim();
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET is missing or too short. Add a unique random secret of at least 32 bytes to .env.",
    );
  }

  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is missing. Set it to http://localhost:3000 in .env.");
  }

  // Playwright launches the production-built app with `next start`, which sets
  // NODE_ENV=production. Use the explicit test flag instead, and only relax the
  // sign-in threshold when the configured auth origin is a loopback address.
  // This keeps the normal five-attempt limit unchanged for every deployed host.
  const authHostname = new URL(baseURL).hostname;
  const isLocalE2ETestMode =
    process.env.NASQ_E2E_TEST_MODE === "1" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(authHostname);

  return {
    appName: "نَسَق",
    baseURL,
    secret,
    trustedOrigins:
      process.env.NODE_ENV === "production"
        ? [baseURL]
        : [baseURL, "http://localhost:3000", "http://127.0.0.1:3000"],
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      disableSignUp,
      autoSignIn,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: isLocalE2ETestMode ? 100 : 5 },
      },
    },
  };
}
