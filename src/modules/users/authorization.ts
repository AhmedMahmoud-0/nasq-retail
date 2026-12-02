import "server-only";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { PermissionKey } from "./permissions";

export interface UserAccessProfile {
  userId: string;
  active: boolean;
  roleKeys: string[];
  permissions: Set<string>;
}

export async function getUserAccessProfile(userId: string): Promise<UserAccessProfile | null> {
  const prisma = getPrismaClient();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      userRoles: {
        select: {
          role: {
            select: {
              key: true,
              rolePermissions: {
                select: { permission: { select: { key: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (!user || !user.isActive) return null;

  const roleKeys = user.userRoles.map((assignment) => assignment.role.key);
  const permissions = new Set(
    user.userRoles.flatMap((assignment) =>
      assignment.role.rolePermissions.map((grant) => grant.permission.key),
    ),
  );

  return { userId, active: true, roleKeys, permissions };
}

export async function userHasPermission(
  userId: string,
  permission: PermissionKey,
): Promise<boolean> {
  const profile = await getUserAccessProfile(userId);
  return profile?.permissions.has(permission) ?? false;
}

export async function requireUserPermission(
  userId: string,
  permission: PermissionKey,
): Promise<UserAccessProfile> {
  const profile = await getUserAccessProfile(userId);
  if (!profile || !profile.permissions.has(permission)) {
    throw new AppError("ليست لديك صلاحية لتنفيذ هذا الإجراء.", {
      code: "FORBIDDEN",
      statusCode: 403,
      exposeMessage: true,
    });
  }
  return profile;
}
