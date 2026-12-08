import { expect, test, type Page } from "@playwright/test";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(user.email);
  await page.getByLabel("كلمة المرور").fill(user.password);
  const response = page.waitForResponse((item) => {
    const url = new URL(item.url());
    return url.pathname === "/api/auth/sign-in/email" && item.request().method() === "POST";
  });
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  expect((await response).ok()).toBe(true);
}

test("admin receives the shared dashboard shell and its permitted navigation", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  try {
    await signIn(page, user);
    await expect(page.getByRole("navigation", { name: "التنقل الرئيسي" })).toBeVisible();
    await expect(page.getByRole("link", { name: "لوحة التحكم" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "المنتجات" })).toBeVisible();
    await expect(page.getByRole("link", { name: "المخزون" })).toBeVisible();
    await expect(page.getByRole("link", { name: "المستخدمون" })).toBeVisible();
    await expect(page.getByRole("link", { name: "القيود اليومية" })).toBeVisible();
    await expect(page.getByRole("link", { name: "الخزينة والبنوك" })).toBeVisible();
    await expect(page.getByRole("link", { name: "المقبوضات والمدفوعات" })).toBeVisible();
    await expect(page.getByRole("link", { name: "المصروفات" })).toBeVisible();
    await expect(page.getByRole("link", { name: "الأدوار والصلاحيات" })).toBeVisible();
    await expect(page.getByRole("link", { name: "إعدادات النشاط" })).toBeVisible();
    await expect(page.getByRole("link", { name: "سجل التدقيق" })).toBeVisible();

    await page.getByRole("link", { name: "المستخدمون" }).click();
    await expect(page).toHaveURL(/\/dashboard\/users$/);
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "المستخدمون" })).toBeVisible();
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});

test("cashier navigation contains no administration links", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user);
    const navigation = page.getByRole("navigation", { name: "التنقل الرئيسي" });
    await expect(navigation.getByRole("link", { name: "لوحة التحكم" })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "المنتجات" })).toHaveCount(0);
    await expect(navigation.getByRole("link", { name: "المخزون" })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "المستخدمون" })).toHaveCount(0);
    await expect(navigation.getByRole("link", { name: "الأدوار والصلاحيات" })).toHaveCount(0);
    await expect(navigation.getByRole("link", { name: "إعدادات النشاط" })).toHaveCount(0);
    await expect(navigation.getByRole("link", { name: "سجل التدقيق" })).toHaveCount(0);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});

test("mobile navigation opens, follows a route, and closes", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, user);

    const menuButton = page.getByRole("button", { name: "فتح قائمة التنقل" });
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await menuButton.click();

    const mobileNavigation = page.getByRole("navigation", { name: "التنقل الرئيسي على الهاتف" });
    await expect(mobileNavigation).toBeVisible();
    await expect(page.getByRole("button", { name: "إغلاق قائمة التنقل" })).toHaveAttribute("aria-expanded", "true");
    await mobileNavigation.getByRole("link", { name: "الأدوار والصلاحيات" }).click();

    await expect(page).toHaveURL(/\/dashboard\/roles$/);
    await expect(page.getByRole("heading", { name: "الأدوار والصلاحيات" })).toBeVisible();
    await expect(page.getByRole("button", { name: "فتح قائمة التنقل" })).toHaveAttribute("aria-expanded", "false");
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
