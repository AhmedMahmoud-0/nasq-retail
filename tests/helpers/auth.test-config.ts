import "dotenv/config";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { createAuthOptions } from "../../src/server/auth/auth-options";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required for authentication tests.");
}

const testGlobal = globalThis as typeof globalThis & { nasqAuthTestPrisma?: PrismaClient };
const testPrisma =
  testGlobal.nasqAuthTestPrisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

if (process.env.NODE_ENV !== "production") {
  testGlobal.nasqAuthTestPrisma = testPrisma;
}

// This test-only instance enables test data setup and sign-up for test fixtures only.
// It is never imported by the application or its production auth route.
export const testAuth = betterAuth({
  ...createAuthOptions(testPrisma, false),
  plugins: [testUtils()],
});

export { testPrisma };
