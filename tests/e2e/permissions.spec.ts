import { expect, test } from "@playwright/test";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";
import { testPrisma } from "../helpers/auth.test-config";

async function signIn(page: import("@playwright/test").Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(user.email);
  await page.getByLabel("كلمة المرور").fill(user.password);
  const signInResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/auth/sign-in/email" && response.request().method() === "POST";
  });
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  expect((await signInResponse).ok()).toBe(true);
}

test("cashier cannot access user administration APIs", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user);
    const response = await page.request.get(new URL("/api/admin/users", page.url()).toString());
    expect(response.status()).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});

test("admin can view users and the role permission matrix", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  try {
    await signIn(page, user);
    const usersResponse = await page.request.get(new URL("/api/admin/users", page.url()).toString());
    const rolesResponse = await page.request.get(new URL("/api/admin/roles", page.url()).toString());
    expect(usersResponse.status()).toBe(200);
    expect(rolesResponse.status()).toBe(200);
    const roles = (await rolesResponse.json()).data.roles as Array<{ key: string; permissions: Array<{ key: string }> }>;
    const cashier = roles.find((role) => role.key === "cashier");
    expect(cashier).toBeTruthy();
    expect(cashier?.permissions.some((permission) => permission.key.startsWith("finance."))).toBe(false);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});

test("customer cannot enter the administration dashboard", async ({ page }) => {
  const user = await createRoleCredentialUser("customer");
  try {
    // Successful sign-in already sends the browser to /dashboard. The dashboard
    // layout then redirects customer accounts to /forbidden. Do not start a second
    // page.goto while that client-side navigation is still in progress; doing so
    // aborts the in-flight navigation and makes Playwright report ERR_ABORTED.
    await signIn(page, user);
    await expect(page).toHaveURL(/\/forbidden$/, { timeout: 10_000 });
    await expect(page.getByRole("heading", { name: "ليست لديك صلاحية للوصول إلى هذه الصفحة" })).toBeVisible();
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});


test("admin can change a user's role and deactivate the account", async ({ page }) => {
  const admin = await createRoleCredentialUser("admin");
  const target = await createRoleCredentialUser("customer");
  try {
    await signIn(page, admin);
    const roleResponse = await page.request.put(
      new URL(`/api/admin/users/${encodeURIComponent(target.id)}/roles`, page.url()).toString(),
      { data: { roleKeys: ["cashier"] } },
    );
    expect(roleResponse.status()).toBe(200);
    const rolePayload = await roleResponse.json();
    expect(rolePayload.data.user.roles.map((role: { key: string }) => role.key)).toEqual(["cashier"]);

    const statusResponse = await page.request.patch(
      new URL(`/api/admin/users/${encodeURIComponent(target.id)}/status`, page.url()).toString(),
      { data: { isActive: false } },
    );
    expect(statusResponse.status()).toBe(200);
    expect((await statusResponse.json()).data.user.isActive).toBe(false);
  } finally {
    await deleteRoleCredentialUser(target.id);
    await deleteRoleCredentialUser(admin.id);
  }
});

test("admin can provision a new user with a selected role", async ({ page }) => {
  const admin = await createRoleCredentialUser("admin");
  const createdEmail = `nasq-created-${Date.now()}@example.test`;
  let createdUserId: string | undefined;
  try {
    await signIn(page, admin);
    const response = await page.request.post(new URL("/api/admin/users", page.url()).toString(), {
      data: {
        name: "عميل تم إنشاؤه من الاختبار",
        email: createdEmail,
        password: "Nasq-Provisioned-Password-2026!",
        roleKeys: ["customer"],
      },
    });
    expect(response.status()).toBe(201);
    const payload = await response.json();
    createdUserId = payload.data.user.id as string;
    expect(payload.data.user.roles.map((role: { key: string }) => role.key)).toEqual(["customer"]);
  } finally {
    const provisioned = createdUserId
      ? { id: createdUserId }
      : await testPrisma.user.findUnique({ where: { email: createdEmail }, select: { id: true } });
    if (provisioned) await deleteRoleCredentialUser(provisioned.id);
    await deleteRoleCredentialUser(admin.id);
  }
});
