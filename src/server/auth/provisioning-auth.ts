import "server-only";
import { betterAuth } from "better-auth";
import { createAuthOptions } from "./auth-options";
import { getPrismaClient } from "../db/prisma";

// This instance is server-only and is never mounted as an HTTP handler.
// Public sign-up remains disabled on the application's exposed auth route.
const prisma = getPrismaClient();
export const provisioningAuth = betterAuth(createAuthOptions(prisma, false, false));
