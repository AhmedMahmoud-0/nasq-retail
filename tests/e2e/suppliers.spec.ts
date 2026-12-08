import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";
import { testPrisma } from "../helpers/auth.test-config";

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
  await expect(page).toHaveURL(new RegExp(`${expectedDestination.replaceAll("/", "\\/")}$`), { timeout: 10_000 });
}

test("Admin can create, search, edit, and inspect a supplier account ledger", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const code = `E2E-${randomUUID().slice(0, 7).toUpperCase()}`;
  let supplierId = "";
  try {
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "الموردون" })).toBeVisible();
    await page.goto("/dashboard/suppliers");
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "الموردون", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "إضافة مورد", exact: true }).click();
    await page.getByLabel("كود المورد *").fill(code);
    await page.getByLabel("اسم المورد *").fill("مورد اختبار المتصفح");
    await page.getByLabel("رقم الهاتف").fill("+20 100 111 2222");
    await page.getByRole("button", { name: "حفظ المورد", exact: true }).click();
    await expect(page.getByText("تمت إضافة المورد بنجاح.", { exact: true })).toBeVisible();
    const supplier = await testPrisma.supplier.findUniqueOrThrow({ where: { code }, select: { id: true } });
    supplierId = supplier.id;

    await page.getByLabel("بحث الموردين").fill(code);
    await page.getByRole("button", { name: "بحث", exact: true }).click();
    const row = page.getByRole("row").filter({ hasText: code });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "تعديل", exact: true }).click();
    await page.getByLabel("اسم المورد *").fill("مورد اختبار المتصفح بعد التعديل");
    await page.getByRole("button", { name: "حفظ التعديلات", exact: true }).click();
    await expect(page.getByText("تم تحديث بيانات المورد.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "عرض الحساب", exact: true }).click();
    await expect(page.getByText("كشف حساب المورد", { exact: true })).toBeVisible();
    await expect(page.getByText("لا توجد حركات مالية مسجلة لهذا المورد")).toBeVisible();
  } finally {
    if (supplierId) {
      await testPrisma.auditLog.deleteMany({ where: { entityType: "SUPPLIER", entityId: supplierId } });
      await testPrisma.supplierLedgerEntry.deleteMany({ where: { supplierId } });
      await testPrisma.supplier.deleteMany({ where: { id: supplierId } });
    }
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot view supplier records or call supplier APIs", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "الموردون" })).toHaveCount(0);
    await page.goto("/dashboard/suppliers");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/suppliers")).status()).toBe(403);
    expect((await page.request.post("/api/admin/suppliers", { data: { code: "DENIED-01", name: "غير مصرح" } })).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
