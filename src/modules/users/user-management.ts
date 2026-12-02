import "server-only";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { provisioningAuth } from "@/server/auth/provisioning-auth";
import type { RoleKey } from "./permissions";

export async function listManagedUsers(page: number, pageSize: number) {
  const prisma = getPrismaClient();
  const [total, users] = await prisma.$transaction([
    prisma.user.count(),
    prisma.user.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
        userRoles: { select: { role: { select: { key: true, name: true } } } },
      },
    }),
  ]);

  return {
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
      roles: user.userRoles.map((assignment) => ({
        key: assignment.role.key,
        name: assignment.role.name,
      })),
    })),
    page,
    pageSize,
    total,
  };
}

export async function listRoleMatrix() {
  const prisma = getPrismaClient();
  const roles = await prisma.role.findMany({
    orderBy: { key: "asc" },
    select: {
      key: true,
      name: true,
      description: true,
      isSystem: true,
      _count: { select: { userRoles: true } },
      rolePermissions: {
        orderBy: { permission: { group: "asc" } },
        select: {
          permission: {
            select: { key: true, name: true, group: true, description: true },
          },
        },
      },
    },
  });

  return roles.map((role) => ({
    key: role.key,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    userCount: role._count.userRoles,
    permissions: role.rolePermissions.map((grant) => grant.permission),
  }));
}

export async function createManagedUser(input: {
  name: string;
  email: string;
  password: string;
  roleKeys: RoleKey[];
}, actorUserId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    throw new AppError("يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.", {
      code: "EMAIL_ALREADY_EXISTS",
      statusCode: 409,
    });
  }

  const roles = await prisma.role.findMany({
    where: { key: { in: input.roleKeys } },
    select: { id: true },
  });
  if (roles.length !== input.roleKeys.length) {
    throw new AppError("أحد الأدوار المحددة غير موجود.", { code: "ROLE_NOT_FOUND", statusCode: 400 });
  }

  let userId: string;
  try {
    const created = await provisioningAuth.api.signUpEmail({
      body: { name: input.name, email: input.email, password: input.password },
    });
    const persistedUser = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (!persistedUser || persistedUser.id !== created.user.id) {
      throw new AppError("يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.", {
        code: "EMAIL_ALREADY_EXISTS",
        statusCode: 409,
      });
    }
    userId = persistedUser.id;
  } catch (error) {
    const duplicate = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (duplicate) {
      throw new AppError("يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.", {
        code: "EMAIL_ALREADY_EXISTS",
        statusCode: 409,
      });
    }
    throw error;
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.userRole.createMany({
        data: roles.map((role) => ({ userId, roleId: role.id })),
      });
      const actor = await tx.user.findUnique({
        where: { id: actorUserId },
        select: { name: true, email: true },
      });
      await tx.auditLog.create({
        data: {
          actorUserId,
          actorName: actor?.name ?? "مستخدم النظام",
          actorEmail: actor?.email ?? null,
          action: "USER_CREATED",
          entityType: "USER",
          entityId: userId,
          summary: `إنشاء حساب للمستخدم ${input.name} وتعيين دوره الأولي.`,
          afterData: { name: input.name, roleKeys: input.roleKeys },
        },
      });
    });
  } catch (error) {
    await prisma.user.deleteMany({ where: { id: userId } });
    throw error;
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      userRoles: { select: { role: { select: { key: true, name: true } } } },
    },
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    roles: user.userRoles.map((assignment) => assignment.role),
  };
}

export async function replaceUserRoles(targetUserId: string, actorUserId: string, roleKeys: RoleKey[]) {
  if (targetUserId === actorUserId) {
    throw new AppError("لا يمكن تغيير أدوار حسابك من هذه الشاشة.", {
      code: "SELF_ROLE_CHANGE_NOT_ALLOWED",
      statusCode: 409,
    });
  }

  const prisma = getPrismaClient();
  const roleRecords = await prisma.role.findMany({
    where: { key: { in: roleKeys } },
    select: { id: true, key: true },
  });
  if (roleRecords.length !== roleKeys.length) {
    throw new AppError("أحد الأدوار المحددة غير موجود.", { code: "ROLE_NOT_FOUND", statusCode: 400 });
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true, isActive: true, userRoles: { select: { role: { select: { key: true } } } } },
    });
    if (!target) throw new AppError("المستخدم غير موجود.", { code: "USER_NOT_FOUND", statusCode: 404 });

    const previousRoleKeys = target.userRoles.map((assignment) => assignment.role.key).sort();
    const nextRoleKeys = [...roleKeys].sort();
    const hadAdmin = target.userRoles.some((assignment) => assignment.role.key === "admin");
    const willBeAdmin = roleKeys.includes("admin");
    if (hadAdmin && !willBeAdmin && target.isActive) {
      const activeAdmins = await tx.user.count({
        where: { isActive: true, userRoles: { some: { role: { key: "admin" } } } },
      });
      if (activeAdmins <= 1) {
        throw new AppError("لا يمكن إزالة دور آخر مدير نشط في النظام.", {
          code: "LAST_ACTIVE_ADMIN",
          statusCode: 409,
        });
      }
    }

    await tx.userRole.deleteMany({ where: { userId: targetUserId } });
    await tx.userRole.createMany({
      data: roleRecords.map((role) => ({ userId: targetUserId, roleId: role.id })),
    });
    if (previousRoleKeys.join("|") !== nextRoleKeys.join("|")) {
      const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
      await tx.auditLog.create({
        data: {
          actorUserId,
          actorName: actor?.name ?? "مستخدم النظام",
          actorEmail: actor?.email ?? null,
          action: "USER_ROLE_CHANGED",
          entityType: "USER",
          entityId: targetUserId,
          summary: `تغيير أدوار المستخدم ${target.name}.`,
          beforeData: { roleKeys: previousRoleKeys },
          afterData: { roleKeys: nextRoleKeys },
        },
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true, isActive: true, userRoles: { select: { role: { select: { key: true, name: true } } } } },
    });
  }, { isolationLevel: "Serializable" });
}

export async function setManagedUserStatus(targetUserId: string, actorUserId: string, isActive: boolean) {
  if (!isActive && targetUserId === actorUserId) {
    throw new AppError("لا يمكن تعطيل حسابك الحالي.", {
      code: "SELF_DEACTIVATION_NOT_ALLOWED",
      statusCode: 409,
    });
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true, isActive: true, userRoles: { select: { role: { select: { key: true } } } } },
    });
    if (!target) throw new AppError("المستخدم غير موجود.", { code: "USER_NOT_FOUND", statusCode: 404 });

    const isAdmin = target.userRoles.some((assignment) => assignment.role.key === "admin");
    if (!isActive && target.isActive && isAdmin) {
      const activeAdmins = await tx.user.count({
        where: { isActive: true, userRoles: { some: { role: { key: "admin" } } } },
      });
      if (activeAdmins <= 1) {
        throw new AppError("لا يمكن تعطيل آخر مدير نشط في النظام.", {
          code: "LAST_ACTIVE_ADMIN",
          statusCode: 409,
        });
      }
    }

    if (target.isActive !== isActive) {
      await tx.user.update({ where: { id: targetUserId }, data: { isActive } });
      if (!isActive) {
        await tx.session.deleteMany({ where: { userId: targetUserId } });
      }
      const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
      await tx.auditLog.create({
        data: {
          actorUserId,
          actorName: actor?.name ?? "مستخدم النظام",
          actorEmail: actor?.email ?? null,
          action: "USER_STATUS_CHANGED",
          entityType: "USER",
          entityId: targetUserId,
          summary: `${isActive ? "تفعيل" : "تعطيل"} حساب المستخدم ${target.name}.`,
          beforeData: { isActive: target.isActive },
          afterData: { isActive },
        },
      });
    }
    return { id: targetUserId, isActive };
  }, { isolationLevel: "Serializable" });
}
