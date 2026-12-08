import { expect, test, type Page } from "@playwright/test";
import { randomInt } from "node:crypto";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";
import { testPrisma } from "../helpers/auth.test-config";

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(user.email);
  await page.getByLabel("كلمة المرور").fill(user.password);
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/auth/sign-in/email" && response.request().method() === "POST";
  });
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  expect((await responsePromise).ok()).toBe(true);
}

test("Admin can view the seeded chart of accounts and create a detail account", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const code = `96${randomInt(0, 1_000_000).toString().padStart(6, "0")}`;
  try {
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "دليل الحسابات" })).toBeVisible();
    await page.goto("/dashboard/finance/chart-of-accounts");
    await expect(page.locator("#dashboard-content h1")).toHaveText("دليل الحسابات");

    // The same account names also appear in the system-mapping cards above the table.
    // Scope these assertions to the chart table so duplicate page text cannot trigger strict-mode errors.
    const chartSection = page.locator("section").filter({ hasText: "الحسابات مرتبة بالكود" });
    await expect(chartSection).toHaveCount(1);
    const accountsTable = chartSection.getByRole("table");
    await expect(accountsTable).toHaveCount(1);
    for (const accountName of ["الخزينة النقدية", "حسابات البنوك", "إيرادات المبيعات"]) {
      const accountRow = accountsTable.locator("tbody tr").filter({ hasText: accountName });
      await expect(accountRow).toHaveCount(1);
      await expect(accountRow).toBeVisible();
    }

    await chartSection.getByRole("button", { name: "إضافة حساب", exact: true }).click();

    // The account form and the list filter both have a field labelled "التصنيف".
    // Locate the form by its own content, then resolve every field within that form.
    const createForm = chartSection.locator("form").filter({ hasText: "كود الحساب" });
    await expect(createForm).toHaveCount(1);
    await createForm.getByLabel("كود الحساب").fill(code);
    await createForm.getByLabel("اسم الحساب").fill("حساب اختبار واجهة المستخدم");
    await createForm.getByLabel("التصنيف").selectOption("ASSET");
    await createForm.getByRole("button", { name: "حفظ الحساب", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("تم إنشاء الحساب وإضافته إلى دليل الحسابات.");

    const createdAccountCodeCell = accountsTable.getByRole("cell", { name: code, exact: true });
    await expect(createdAccountCodeCell).toHaveCount(1);
    await expect(createdAccountCodeCell).toBeVisible();
  } finally {
    // Clean up by the unique generated code even if the UI assertion fails after creation.
    const created = await testPrisma.chartAccount.findUnique({ where: { code }, select: { id: true } });
    if (created) {
      await testPrisma.auditLog.deleteMany({ where: { entityType: "CHART_ACCOUNT", entityId: created.id } });
      await testPrisma.chartAccount.deleteMany({ where: { id: created.id } });
    }
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot view the chart of accounts or its API", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "دليل الحسابات" })).toHaveCount(0);
    await page.goto("/dashboard/finance/chart-of-accounts");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/finance/chart-of-accounts")).status()).toBe(403);
    expect((await page.request.post("/api/admin/finance/chart-of-accounts", { data: {} })).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
