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

function numericAccountCode() {
  return `9${randomUUID().replace(/[^0-9]/g, "").slice(0, 11).padEnd(11, "8")}`;
}

test("Admin can create an expense category, record a cash expense and retrieve its attachment and journal trail", async ({ page }) => {
  const suffix = randomUUID();
  const reference = `EXP-E2E-${suffix.slice(0, 8).toUpperCase()}`;
  const fundingReference = `EXP-FUND-${suffix.slice(0, 8).toUpperCase()}`;
  const user = await createRoleCredentialUser("admin");
  let expenseAccountId: string | null = null;
  let categoryId: string | null = null;
  let expenseId: string | null = null;
  const movementIds: string[] = [];
  const journalIds: string[] = [];
  try {
    const [expenseGroup, cashAccount, cashMethod, fundingAccount] = await Promise.all([
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EXPENSE", isGroup: true, isActive: true }, select: { id: true } }),
      testPrisma.financeCashAccount.findFirstOrThrow({ where: { type: "CASH", isActive: true, isDefault: true }, select: { id: true } }),
      testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "CASH" }, select: { id: true } }),
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EQUITY", isActive: true, isGroup: false, systemMapping: null }, select: { id: true } }),
    ]);
    const expenseAccount = await testPrisma.chartAccount.create({ data: {
      code: numericAccountCode(), name: `حساب مصروف اختبار ${suffix.slice(0, 6)}`, type: "EXPENSE", normalSide: "DEBIT",
      parentId: expenseGroup.id, isGroup: false, isSystem: false, isActive: true,
    } });
    expenseAccountId = expenseAccount.id;
    await signIn(page, user);
    const fundingResponse = await page.request.post(new URL("/api/admin/finance/cash-movements", page.url()).toString(), {
      data: {
        direction: "RECEIPT", financeCashAccountId: cashAccount.id, paymentMethodId: cashMethod.id,
        counterAccountId: fundingAccount.id, amount: "1000.00", reference: fundingReference,
        notes: "تمويل تجربة المصروفات", occurredAt: new Date().toISOString(),
      },
    });
    expect(fundingResponse.status()).toBe(201);
    const fundingBody = await fundingResponse.json() as { data: { movement: { id: string; journalEntry: { id: string } } } };
    movementIds.push(fundingBody.data.movement.id);
    journalIds.push(fundingBody.data.movement.journalEntry.id);

    await expect(page.getByRole("link", { name: "المصروفات", exact: true })).toBeVisible();
    await page.goto("/dashboard/finance/expenses");
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "المصروفات", exact: true })).toBeVisible();

    await page.getByLabel("كود تصنيف المصروف").fill(`RENT-${suffix.slice(0, 6).toUpperCase()}`);
    await page.getByLabel("اسم تصنيف المصروف").fill("مصروفات تشغيل اختبار");
    await page.getByLabel("حساب المصروفات").selectOption(expenseAccount.id);
    await page.getByRole("button", { name: "إضافة التصنيف", exact: true }).click();
    await expect(page.getByText("تم إنشاء تصنيف المصروف وربطه بحساب المصروفات.", { exact: true })).toBeVisible();
    const category = await testPrisma.expenseCategory.findFirstOrThrow({ where: { chartAccountId: expenseAccount.id }, select: { id: true } });
    categoryId = category.id;

    await page.getByLabel("تصنيف المصروف *").selectOption(category.id);
    await page.getByLabel("حساب الخزينة / البنك *").selectOption(cashAccount.id);
    await page.getByLabel("طريقة الدفع *").selectOption(cashMethod.id);
    await page.getByLabel("المبلغ").fill("60.00");
    await page.getByLabel("تاريخ المصروف").fill(new Date().toISOString().slice(0, 10));
    await page.getByLabel("مرجع المصروف").fill(reference);
    await page.getByLabel("بيان المصروف").fill("فاتورة كهرباء تجريبية");
    await page.getByLabel("مرفق المصروف").setInputFiles({
      name: "electricity-receipt.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.7\nNasq expense attachment"),
    });
    await page.getByRole("button", { name: "تسجيل المصروف وترحيله", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "تم تسجيل المصروف" })).toBeVisible();

    const expense = await testPrisma.expense.findFirstOrThrow({ where: { reference }, select: { id: true, amount: true, attachmentFileName: true, categoryNameSnapshot: true } });
    expenseId = expense.id;
    expect(expense.amount.toFixed(2)).toBe("60.00");
    expect(expense.attachmentFileName).toBe("electricity-receipt.pdf");
    expect(expense.categoryNameSnapshot).toBe("مصروفات تشغيل اختبار");
    const movement = await testPrisma.cashMovement.findUniqueOrThrow({ where: { expenseId: expense.id }, select: { id: true, journalEntryId: true } });
    movementIds.push(movement.id);
    journalIds.push(movement.journalEntryId);
    const journal = await testPrisma.journalEntry.findUniqueOrThrow({ where: { id: movement.journalEntryId }, select: { status: true, totalDebit: true, totalCredit: true, sourceType: true } });
    expect(journal).toMatchObject({ status: "POSTED", sourceType: "EXPENSE" });
    expect(journal.totalDebit.toFixed(2)).toBe("60.00");
    expect(journal.totalCredit.toFixed(2)).toBe("60.00");
    const attachmentResponse = await page.request.get(`/api/admin/finance/expenses/${expense.id}/attachment`);
    expect(attachmentResponse.status()).toBe(200);
    expect(attachmentResponse.headers()["content-type"]).toBe("application/pdf");
  } finally {
    if (movementIds.length) {
      await testPrisma.auditLog.deleteMany({ where: { entityType: "CASH_MOVEMENT", entityId: { in: movementIds } } });
      await testPrisma.cashMovement.deleteMany({ where: { id: { in: movementIds } } });
    }
    if (journalIds.length) {
      await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: journalIds } } });
      await testPrisma.auditLog.deleteMany({ where: { entityType: "JOURNAL_ENTRY", entityId: { in: journalIds } } });
      await testPrisma.journalEntry.deleteMany({ where: { id: { in: journalIds } } });
    }
    if (expenseId) {
      await testPrisma.auditLog.deleteMany({ where: { entityType: "EXPENSE", entityId: expenseId } });
      await testPrisma.expense.deleteMany({ where: { id: expenseId } });
    }
    if (categoryId) {
      await testPrisma.auditLog.deleteMany({ where: { entityType: "EXPENSE_CATEGORY", entityId: categoryId } });
      await testPrisma.expenseCategory.deleteMany({ where: { id: categoryId } });
    }
    if (expenseAccountId) await testPrisma.chartAccount.deleteMany({ where: { id: expenseAccountId } });
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot view or manage expenses or expense categories", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "المصروفات", exact: true })).toHaveCount(0);
    await page.goto("/dashboard/finance/expenses");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/finance/expenses")).status()).toBe(403);
    expect((await page.request.get("/api/admin/finance/expense-categories")).status()).toBe(403);
    expect((await page.request.post("/api/admin/finance/expense-categories", { data: {} })).status()).toBe(403);
    expect((await page.request.post("/api/admin/finance/expenses", { data: {} })).status()).toBe(403);
    expect((await page.request.patch("/api/admin/finance/expense-categories/not-a-real-category", { data: { isActive: false } })).status()).toBe(403);
    expect((await page.request.get("/api/admin/finance/expenses/not-a-real-expense/attachment")).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
