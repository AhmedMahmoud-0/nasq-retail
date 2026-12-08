import "dotenv/config";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import type { PrismaClient } from "../../generated/prisma/client";

export function createAuthOptions(
  prisma: PrismaClient,
  disableSignUp: boolean,
  autoSignIn = true,
  assignCustomerRoleOnSignUp = false,
) {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  const baseURL = process.env.BETTER_AUTH_URL?.trim();
  // Playwright runs the production build through `next start`, so NODE_ENV is
  // intentionally "production" during E2E. Relax the auth threshold only when
  // the dedicated test flag is present AND Better Auth is bound to a loopback host.
  // This keeps the production threshold unchanged for any public deployment.
  const isLoopbackAuthHost = (() => {
    if (!baseURL) return false;

    try {
      const hostname = new URL(baseURL).hostname.replace(/^\[|\]$/g, "");
      return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    } catch {
      // The required baseURL validation below returns the actionable config error.
      return false;
    }
  })();
  const isE2ETestMode =
    process.env.NASQ_E2E_TEST_MODE === "1" && isLoopbackAuthHost;

  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET is missing or too short. Add a unique random secret of at least 32 bytes to .env.",
    );
  }

  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is missing. Set it to http://localhost:3000 in .env.");
  }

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
      revokeSessionsOnPasswordReset: true,
      ...(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim()
        ? {
            sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
              const response = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from: process.env.RESEND_FROM_EMAIL?.trim(),
                  to: [user.email],
                  subject: "إعادة تعيين كلمة المرور | نَسَق",
                  html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.8"><h2>إعادة تعيين كلمة المرور</h2><p>تلقينا طلبًا لإعادة تعيين كلمة مرور حسابك في نَسَق.</p><p><a href="${url}">إعادة تعيين كلمة المرور</a></p><p>ينتهي الرابط خلال ساعة. تجاهل الرسالة إن لم تطلب ذلك.</p></div>`,
                }),
              });
              if (!response.ok) {
                throw new Error("تعذر إرسال رسالة إعادة تعيين كلمة المرور عبر مزود البريد.");
              }
            },
          }
        : {}),
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    ...(assignCustomerRoleOnSignUp
      ? {
          databaseHooks: {
            user: {
              create: {
                after: async (user: { id: string }) => {
                  const customerRole = await prisma.role.findUnique({
                    where: { key: "customer" },
                    select: { id: true },
                  });
                  if (!customerRole) {
                    throw new Error("Customer role is missing. Run database migrations before enabling public registration.");
                  }
                  await prisma.userRole.createMany({
                    data: [{ userId: user.id, roleId: customerRole.id }],
                    skipDuplicates: true,
                  });
                },
              },
            },
          },
        }
      : {}),
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: isE2ETestMode ? 100 : 5 },
        "/sign-up/email": { window: 60, max: isE2ETestMode ? 100 : 5 },
      },
    },
  };
}
