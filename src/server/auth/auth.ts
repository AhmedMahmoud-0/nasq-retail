import "server-only";
import { betterAuth } from "better-auth";
import { createAuthOptions } from "./auth-options";
import { getPrismaClient } from "../db/prisma";

// Public sign-up is enabled only on the public auth instance. Its database hook
// assigns the built-in customer role; staff provisioning uses a separate server-only instance.
export const auth = betterAuth(createAuthOptions(getPrismaClient(), false, true, true));
