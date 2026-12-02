import "server-only";
import { betterAuth } from "better-auth";
import { createAuthOptions } from "./auth-options";
import { getPrismaClient } from "../db/prisma";

// Public sign-up is intentionally disabled. User provisioning is defined in Update 1.3/1.5.
export const auth = betterAuth(createAuthOptions(getPrismaClient(), true));
