import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { TestHelpers } from "better-auth/plugins";
import { testAuth, testPrisma } from "../helpers/auth.test-config";

let helpers: TestHelpers;
const createdUserIds = new Set<string>();

beforeAll(async () => {
  const context = await testAuth.$context;
  helpers = context.test;
});

afterEach(async () => {
  for (const userId of createdUserIds) {
    await helpers.deleteUser(userId);
  }
  createdUserIds.clear();
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

function uniqueEmail(label: string): string {
  return `nasq-${label}-${randomUUID()}@example.test`;
}

describe("authentication foundation", () => {
  it("creates a credential account with a hashed password and accepts valid credentials", async () => {
    const email = uniqueEmail("valid-login");
    const password = "Nasq-Test-Password-2026!";
    const signedUp = await testAuth.api.signUpEmail({
      body: { name: "مستخدم اختبار نَسَق", email, password },
    });
    createdUserIds.add(signedUp.user.id);

    const credentialAccount = await testPrisma.account.findFirst({
      where: { userId: signedUp.user.id, providerId: "credential" },
    });

    expect(credentialAccount).not.toBeNull();
    expect(credentialAccount?.password).toBeTruthy();
    expect(credentialAccount?.password).not.toBe(password);

    const signedIn = await testAuth.api.signInEmail({ body: { email, password } });
    expect(signedIn.user.email).toBe(email);
  });

  it("rejects an incorrect password", async () => {
    const email = uniqueEmail("invalid-login");
    const password = "Nasq-Test-Password-2026!";
    const signedUp = await testAuth.api.signUpEmail({
      body: { name: "مستخدم اختبار", email, password },
    });
    createdUserIds.add(signedUp.user.id);

    await expect(
      testAuth.api.signInEmail({ body: { email, password: "Wrong-Password-2026!" } }),
    ).rejects.toThrow();
  });

  it("returns no session for an expired session token", async () => {
    const user = helpers.createUser({
      email: uniqueEmail("expired-session"),
      name: "مستخدم جلسة منتهية",
    });
    await helpers.saveUser(user);
    createdUserIds.add(user.id);

    const login = await helpers.login({ userId: user.id });
    const activeSession = await testAuth.api.getSession({ headers: login.headers });
    expect(activeSession?.user.id).toBe(user.id);

    await testPrisma.session.update({
      where: { id: login.session.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredSession = await testAuth.api.getSession({ headers: login.headers });
    expect(expiredSession).toBeNull();
  });

  it("revokes the current session on sign-out", async () => {
    const user = helpers.createUser({
      email: uniqueEmail("sign-out"),
      name: "مستخدم تسجيل الخروج",
    });
    await helpers.saveUser(user);
    createdUserIds.add(user.id);

    const login = await helpers.login({ userId: user.id });
    expect(await testAuth.api.getSession({ headers: login.headers })).not.toBeNull();

    await testAuth.api.signOut({ headers: login.headers });
    expect(await testAuth.api.getSession({ headers: login.headers })).toBeNull();
  });
});
