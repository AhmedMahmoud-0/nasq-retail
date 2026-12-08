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
  const response = page.waitForResponse((item) => {
    const url = new URL(item.url());
    return url.pathname === "/api/auth/sign-in/email" && item.request().method() === "POST";
  });
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  expect((await response).ok()).toBe(true);
  await expect(page).toHaveURL(new RegExp(`${expectedDestination.replaceAll("/", "\\/")}$`), { timeout: 10_000 });
}

test("Admin can record receipts and payments and keep cash balances synchronized with journal entries", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const reference = `CASH-E2E-${randomUUID().slice(0, 8).toUpperCase()}`;
  const movementIds: string[] = [];
  const journalIds: string[] = [];
  let testRevenueAccountId: string | null = null;
  try {
    const [cashAccount, method, revenueGroup, expense] = await Promise.all([
      testPrisma.financeCashAccount.findFirstOrThrow({ where: { type: "CASH", isActive: true, isDefault: true }, select: { id: true } }),
      testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "CASH" }, select: { id: true } }),
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "REVENUE", isActive: true, isGroup: true }, select: { id: true } }),
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EXPENSE", isActive: true, isGroup: false, systemMapping: null, financeCashAccount: null }, select: { id: true } }),
    ]);
    const revenue = await testPrisma.chartAccount.create({ data: {
      code: `8${randomUUID().replaceAll("-", "").slice(0, 11).split("").map((character) => (parseInt(character, 16) % 10).toString()).join("")}`,
      name: "إيراد اختبار واجهة الخزينة", type: "REVENUE", normalSide: "CREDIT", parentId: revenueGroup.id,
      isGroup: false, isSystem: false, isActive: true,
    }, select: { id: true } });
    testRevenueAccountId = revenue.id;
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "الخزينة والبنوك", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "المقبوضات والمدفوعات", exact: true })).toBeVisible();
    await page.goto("/dashboard/finance/cash-accounts");
    await expect(page.locator("#dashboard-content h1")).toHaveText("الخزينة والبنوك");
    await expect(page.getByText("الأرصدة تُحتسب من القيود اليومية المرحلة", { exact: false })).toBeVisible();
    await page.goto("/dashboard/finance/cash-movements");
    await expect(page.locator("#dashboard-content h1")).toHaveText("المقبوضات والمدفوعات");
    await page.getByLabel("نوع الحركة").selectOption("RECEIPT");
    await page.getByLabel("حساب الخزينة / البنك").selectOption(cashAccount.id);
    await page.getByLabel("طريقة الدفع").selectOption(method.id);
    await page.getByLabel("الحساب المقابل").selectOption(revenue.id);
    await page.getByLabel(/المبلغ/).fill("315.75");
    await page.getByLabel("المرجع").fill(reference);
    await page.getByLabel("البيان / الملاحظات").fill("مقبوضات اختبار واجهة المستخدم");
    await page.getByRole("button", { name: "تسجيل وترحيل الحركة", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("تم تسجيل الحركة وترحيل القيد");

    const receipt = await testPrisma.cashMovement.findFirstOrThrow({ where: { reference }, select: { id: true, journalEntryId: true } });
    movementIds.push(receipt.id);
    journalIds.push(receipt.journalEntryId);
    const receiptJournal = await testPrisma.journalEntry.findUniqueOrThrow({ where: { id: receipt.journalEntryId }, include: { lines: true } });
    expect(receiptJournal.status).toBe("POSTED");
    expect(receiptJournal.totalDebit.toFixed(2)).toBe("315.75");
    expect(receiptJournal.totalCredit.toFixed(2)).toBe("315.75");

    const paymentReference = `${reference}-PAY`;
    await page.getByLabel("نوع الحركة").selectOption("PAYMENT");
    await page.getByLabel("الحساب المقابل").selectOption(expense.id);
    await page.getByLabel(/المبلغ/).fill("100.25");
    await page.getByLabel("المرجع").fill(paymentReference);
    await page.getByLabel("البيان / الملاحظات").fill("مدفوعات اختبار واجهة المستخدم");
    await page.getByRole("button", { name: "تسجيل وترحيل الحركة", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("تم تسجيل الحركة وترحيل القيد");

    const payment = await testPrisma.cashMovement.findFirstOrThrow({ where: { reference: paymentReference }, select: { id: true, journalEntryId: true } });
    movementIds.push(payment.id);
    journalIds.push(payment.journalEntryId);
    const paymentJournal = await testPrisma.journalEntry.findUniqueOrThrow({ where: { id: payment.journalEntryId }, include: { lines: true } });
    expect(paymentJournal.status).toBe("POSTED");
    expect(paymentJournal.totalDebit.toFixed(2)).toBe("100.25");
    expect(paymentJournal.totalCredit.toFixed(2)).toBe("100.25");
  } finally {
    if (movementIds.length) await testPrisma.cashMovement.deleteMany({ where: { id: { in: movementIds } } });
    if (journalIds.length) await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: journalIds } } });
    if (journalIds.length) await testPrisma.auditLog.deleteMany({ where: { entityType: "JOURNAL_ENTRY", entityId: { in: journalIds } } });
    if (journalIds.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: journalIds } } });
    if (movementIds.length) await testPrisma.auditLog.deleteMany({ where: { entityType: "CASH_MOVEMENT", entityId: { in: movementIds } } });
    if (testRevenueAccountId) await testPrisma.chartAccount.deleteMany({ where: { id: testRevenueAccountId } });
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot view treasury or create a cash movement", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "الخزينة والبنوك", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "المقبوضات والمدفوعات", exact: true })).toHaveCount(0);
    await page.goto("/dashboard/finance/cash-movements");
    await expect(page).toHaveURL(/\/forbidden$/);
    const statuses = await page.evaluate(async () => {
      const accountStatus = await fetch("/api/admin/finance/cash-accounts", { cache: "no-store" }).then((response) => response.status);
      const getStatus = await fetch("/api/admin/finance/cash-movements", { cache: "no-store" }).then((response) => response.status);
      const postStatus = await fetch("/api/admin/finance/cash-movements", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
      }).then((response) => response.status);
      return { accountStatus, getStatus, postStatus };
    });
    expect(statuses).toEqual({ accountStatus: 403, getStatus: 403, postStatus: 403 });
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
