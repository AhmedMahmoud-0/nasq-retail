import { expect, test, type Page } from "@playwright/test";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";

async function signIn(
  page: Page,
  user: { email: string; password: string },
  expectedDestination: "/dashboard" | "/dashboard/pos" = "/dashboard",
) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(user.email);
  await page.getByLabel("كلمة المرور").fill(user.password);
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/auth/sign-in/email" && response.request().method() === "POST";
  });
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  expect((await responsePromise).ok()).toBe(true);
  await expect(page).toHaveURL(new RegExp(`${expectedDestination.replaceAll("/", "\\/")}$`));
}

test("Admin can view business settings, primary branch, and the audit log", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  try {
    await signIn(page, user);
    const settingsLink = page.getByRole("link", { name: "إعدادات النشاط" });
    await expect(settingsLink).toBeVisible();
    await expect(settingsLink).toHaveAttribute("href", "/dashboard/settings");
    await settingsLink.click();
    await expect(page).toHaveURL(/\/dashboard\/settings$/);
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "إعدادات النشاط" })).toBeVisible();
    await expect(page.getByText("الفرع الرئيسي")).toBeVisible();
    await expect(page.getByText("المخزن الرئيسي")).toBeVisible();

    await page.getByRole("link", { name: "سجل التدقيق" }).click();
    await expect(page).toHaveURL(/\/dashboard\/audit$/);
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "سجل التدقيق" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot open business settings or the audit log", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "إعدادات النشاط" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "سجل التدقيق" })).toHaveCount(0);

    await page.goto("/dashboard/settings");
    await expect(page).toHaveURL(/\/forbidden$/);
    await page.goto("/dashboard/audit");
    await expect(page).toHaveURL(/\/forbidden$/);

    const statuses = await page.evaluate(async () => {
      const settings = await fetch("/api/admin/settings", { cache: "no-store" });
      return { settings: settings.status };
    });
    expect(statuses.settings).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
