import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { testPrisma } from "../helpers/auth.test-config";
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
  await expect(page).toHaveURL(new RegExp(`${expectedDestination.replaceAll("/", "\\/")}$`), { timeout: 10_000 });
}

async function cleanupUserJournals(userId: string) {
  const entries = await testPrisma.journalEntry.findMany({ where: { createdByUserId: userId }, select: { id: true, sourceType: true } });
  const ids = entries.map((entry) => entry.id);
  if (ids.length) await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: ids } } });
  const reversals = entries.filter((entry) => entry.sourceType === "REVERSAL").map((entry) => entry.id);
  const originals = ids.filter((id) => !reversals.includes(id));
  if (reversals.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: reversals } } });
  if (originals.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: originals } } });
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: userId } });
}

test("Admin can create, post and reverse a balanced manual journal entry", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const reference = `E2E-JE-${randomUUID().slice(0, 8).toUpperCase()}`;
  try {
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "القيود اليومية", exact: true })).toBeVisible();
    await page.goto("/dashboard/finance/journal-entries");
    await expect(page.locator("#dashboard-content h1")).toHaveText("القيود اليومية");

    const createSection = page.locator("section").filter({ hasText: "إنشاء قيد يومية" });
    await expect(createSection).toHaveCount(1);
    await createSection.getByLabel("بيان القيد").fill("قيد اختبار واجهة المستخدم");
    await createSection.getByLabel("مرجع القيد").fill(reference);
    // Manual journal entries must not post directly to mapped cash/bank accounts.
    // Use a non-cash operating expense account for this workflow test.
    await createSection.getByLabel("1 الحساب").selectOption("coa-5200");
    await createSection.getByLabel("1 مدين").fill("100.00");
    await createSection.getByLabel("2 الحساب").selectOption("coa-3100");
    await createSection.getByLabel("2 دائن").fill("90.00");
    await createSection.getByRole("button", { name: "حفظ كمسودة", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("تم إنشاء مسودة القيد");

    const entryCard = page.locator("article").filter({ hasText: reference });
    await expect(entryCard).toHaveCount(1);
    await expect(entryCard.getByText("مسودة", { exact: true })).toBeVisible();
    await expect(entryCard.getByRole("button", { name: "ترحيل القيد", exact: true })).toBeDisabled();
    await entryCard.getByRole("button", { name: "تعديل المسودة", exact: true }).click();
    const editSection = page.locator("section").filter({ hasText: "تعديل مسودة قيد" });
    await expect(editSection).toHaveCount(1);
    await editSection.getByLabel("2 دائن").fill("100.00");
    await editSection.getByRole("button", { name: "حفظ التعديلات", exact: true }).click();
    await expect(entryCard.getByRole("button", { name: "ترحيل القيد", exact: true })).toBeEnabled();
    await entryCard.getByRole("button", { name: "ترحيل القيد", exact: true }).click();
    await expect(entryCard.getByText("مرحّل", { exact: true })).toBeVisible();

    await entryCard.getByRole("button", { name: "عكس القيد", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "عكس القيد" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("سبب العكس").fill("تصحيح قيد واجهة الاختبار");
    await dialog.getByRole("button", { name: "تأكيد إنشاء القيد العكسي", exact: true }).click();
    await expect(entryCard.getByText("معكوس", { exact: true })).toBeVisible();
  } finally {
    await cleanupUserJournals(user.id);
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot view the journal page or its API", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "القيود اليومية", exact: true })).toHaveCount(0);
    await page.goto("/dashboard/finance/journal-entries");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/finance/journal-entries")).status()).toBe(403);
    expect((await page.request.post("/api/admin/finance/journal-entries", { data: {} })).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
