import "server-only";
import { betterAuth } from "better-auth";
import { createAuthOptions } from "./auth-options";
import { getPrismaClient } from "../db/prisma";

// This instance is server-only and is never mounted as an HTTP handler.
// Managed users receive only the roles explicitly assigned by the admin provisioning flow.
const prisma = getPrismaClient();
export const provisioningAuth = betterAuth(createAuthOptions(prisma, false, false));
