import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getUserAccessProfile, requireUserPermission } from "../../src/modules/users/authorization";
import { ROLE_KEYS, ROLE_PERMISSION_KEYS } from "../../src/modules/users/permissions";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

describe("users and permissions database model", () => {
  it("seeds Admin, Cashier, and Customer roles", async () => {
    const roles = await testPrisma.role.findMany({ where: { key: { in: ["admin", "cashier", "customer"] } } });
    expect(roles.map((role) => role.key).sort()).toEqual(["admin", "cashier", "customer"]);
  });

  it("keeps the database permission grants aligned with the role policy", async () => {
    for (const roleKey of ROLE_KEYS) {
      const grants = await testPrisma.rolePermission.findMany({
        where: { role: { key: roleKey } },
        select: { permission: { select: { key: true } } },
      });
      const databasePermissions = grants.map((grant) => grant.permission.key).sort();
      const configuredPermissions = [...ROLE_PERMISSION_KEYS[roleKey]].sort();
      expect(databasePermissions).toEqual(configuredPermissions);
    }
  });

  it("does not assign finance permissions to Cashier", async () => {
    const grants = await testPrisma.rolePermission.findMany({
      where: { role: { key: "cashier" } },
      select: { permission: { select: { key: true } } },
    });
    const permissionKeys = grants.map((grant) => grant.permission.key);
    expect(permissionKeys).toContain("pos.sales.create");
    expect(permissionKeys).toContain("pos.sales.view");
    expect(permissionKeys).not.toContain("finance.view");
    expect(permissionKeys).not.toContain("finance.manage");
    expect(permissionKeys).not.toContain("orders.view");
    expect(permissionKeys).not.toContain("orders.manage");
  });

  it("keeps the customer role separate from administration permissions", async () => {
    const grants = await testPrisma.rolePermission.findMany({
      where: { role: { key: "customer" } },
      select: { permission: { select: { key: true } } },
    });
    const permissionKeys = grants.map((grant) => grant.permission.key);
    expect(permissionKeys).toContain("orders.view.own");
    expect(permissionKeys).toContain("orders.create.own");
    expect(permissionKeys).not.toContain("orders.view");
    expect(permissionKeys).not.toContain("orders.manage");
    expect(permissionKeys).not.toContain("users.manage");
    expect(permissionKeys).not.toContain("finance.view");
  });

  it("denies a Cashier a protected financial permission on the server", async () => {
    const userId = randomUUID();
    const role = await testPrisma.role.findUniqueOrThrow({ where: { key: "cashier" }, select: { id: true } });
    const now = new Date();
    await testPrisma.user.create({
      data: {
        id: userId,
        name: "Cashier Finance Boundary",
        email: `nasq-cashier-finance-${userId}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      },
    });
    await testPrisma.userRole.create({ data: { userId, roleId: role.id } });

    try {
      await expect(requireUserPermission(userId, "finance.view")).rejects.toMatchObject({
        code: "FORBIDDEN",
        statusCode: 403,
      });
    } finally {
      await testPrisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it("does not return an access profile for a deactivated user", async () => {
    const userId = randomUUID();
    const now = new Date();
    await testPrisma.user.create({
      data: {
        id: userId,
        name: "Inactive User",
        email: `nasq-inactive-${userId}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: false,
      },
    });
    try {
      await expect(getUserAccessProfile(userId)).resolves.toBeNull();
    } finally {
      await testPrisma.user.deleteMany({ where: { id: userId } });
    }
  });
});

afterAll(async () => {
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
