import { testAuth, testPrisma } from "./auth.test-config";
import type { RoleKey } from "../../src/modules/users/permissions";
import { randomUUID } from "node:crypto";

export async function createRoleCredentialUser(roleKey: RoleKey) {
  const email = `nasq-role-${roleKey}-${randomUUID()}@example.test`;
  const password = "Nasq-E2E-Role-Password-2026!";
  const created = await testAuth.api.signUpEmail({
    body: { name: `مستخدم اختبار ${roleKey}`, email, password },
  });
  const role = await testPrisma.role.findUniqueOrThrow({ where: { key: roleKey }, select: { id: true } });
  await testPrisma.userRole.create({ data: { userId: created.user.id, roleId: role.id } });
  return { id: created.user.id, email, password, name: created.user.name };
}

export async function deleteRoleCredentialUser(userId: string) {
  await testPrisma.user.deleteMany({ where: { id: userId } });
}
