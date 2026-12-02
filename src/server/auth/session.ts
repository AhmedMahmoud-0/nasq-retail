import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "../errors/app-error";
import { auth } from "./auth";
import { getPrismaClient } from "../db/prisma";
import { requireUserPermission } from "@/modules/users/authorization";
import type { PermissionKey } from "@/modules/users/permissions";

async function getActiveSession(requestHeaders: Headers) {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;

  const user = await getPrismaClient().user.findUnique({
    where: { id: session.user.id },
    select: { isActive: true },
  });

  return user?.isActive ? session : null;
}

export async function getCurrentSession() {
  return getActiveSession(await headers());
}

export async function requirePageSession() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  return session;
}

export async function requirePagePermission(permission: PermissionKey) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  try {
    await requireUserPermission(session.user.id, permission);
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 403) redirect("/forbidden");
    throw error;
  }
  return session;
}

export async function requireApiSession(requestHeaders: Headers) {
  const session = await getActiveSession(requestHeaders);

  if (!session) {
    throw new AppError("يجب تسجيل الدخول للوصول إلى هذا المورد.", {
      code: "UNAUTHENTICATED",
      statusCode: 401,
      exposeMessage: true,
    });
  }

  return session;
}

export async function requireApiPermission(
  requestHeaders: Headers,
  permission: PermissionKey,
) {
  const session = await requireApiSession(requestHeaders);
  await requireUserPermission(session.user.id, permission);
  return session;
}
