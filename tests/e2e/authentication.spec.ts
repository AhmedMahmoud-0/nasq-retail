import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { testAuth, testPrisma } from "../helpers/auth.test-config";

async function createCredentialUser() {
  const email = `nasq-e2e-${randomUUID()}@example.test`;
  const password = "Nasq-E2E-Password-2026!";
  const result = await testAuth.api.signUpEmail({
    body: { name: "مستخدم اختبار الواجهة", email, password },
  });
  const adminRole = await testPrisma.role.findUniqueOrThrow({ where: { key: "admin" }, select: { id: true } });
  await testPrisma.userRole.create({ data: { userId: result.user.id, roleId: adminRole.id } });
  return { email, password, name: result.user.name, id: result.user.id };
}

async function deleteCredentialUser(userId: string) {
  const context = await testAuth.$context;
  await context.test.deleteUser(userId);
}

test("redirects anonymous visitors away from the protected dashboard", async ({ page, request }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "نَسَق" })).toBeVisible();

  const response = await request.get("/api/me", { timeout: 10_000 });
  expect(response.status()).toBe(401);
  expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
});

test("signs in with valid credentials and signs out", async ({ page }) => {
  const user = await createCredentialUser();

  try {
    await page.goto("/login");
    await page.getByLabel("البريد الإلكتروني").fill(user.email);
    await page.getByLabel("كلمة المرور").fill(user.password);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();

    // Never permit credentials to fall back to a GET query string.
    await expect(page).not.toHaveURL(/password=/i);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: `مرحبًا، ${user.name}` })).toBeVisible();

    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    await deleteCredentialUser(user.id);
  }
});

test("shows a generic error for invalid credentials", async ({ page }) => {
  const user = await createCredentialUser();

  try {
    await page.goto("/login");
    await page.getByLabel("البريد الإلكتروني").fill(user.email);
    await page.getByLabel("كلمة المرور").fill("Wrong-E2E-Password-2026!");
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();

    await expect(page.locator('p[role="alert"]')).toHaveText("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    await deleteCredentialUser(user.id);
  }
});
