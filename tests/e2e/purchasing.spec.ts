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

async function createPurchasingFixture() {
  const suffix = randomUUID();
  const categoryId = `purchase-e2e-category-${suffix}`;
  const productId = `purchase-e2e-product-${suffix}`;
  const variantId = `purchase-e2e-variant-${suffix}`;
  const sku = `PUR-E2E-${suffix.slice(0, 8).toUpperCase()}`;
  const supplierCode = `PUR-E2E-${suffix.slice(0, 8).toUpperCase()}`;
  const warehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true },
  });
  await testPrisma.category.create({ data: {
    id: categoryId, name: `تصنيف شراء ${suffix.slice(0, 6)}`, slug: `purchase-e2e-${suffix}`, isActive: true,
  } });
  await testPrisma.product.create({ data: {
    id: productId, name: `منتج شراء ${suffix.slice(0, 6)}`, slug: `purchase-e2e-product-${suffix}`,
    categoryId, basePrice: "300.00", isActive: true, isPublished: true,
  } });
  await testPrisma.productVariant.create({ data: {
    id: variantId, productId, sku, combinationKey: `purchase-e2e-${suffix}`, isActive: true,
  } });
  const supplier = await testPrisma.supplier.create({ data: { code: supplierCode, name: `مورد شراء ${suffix.slice(0, 6)}` } });
  return { categoryId, productId, variantId, sku, supplier, warehouseId: warehouse.id };
}

test("Admin can create and approve a purchase invoice, record a partial payment and receive goods in parts", async ({ page }) => {
  const fixture = await createPurchasingFixture();
  const user = await createRoleCredentialUser("admin");
  const [cashAccount, method, equityAccount] = await Promise.all([
    testPrisma.financeCashAccount.findFirstOrThrow({ where: { type: "CASH", isActive: true, isDefault: true }, select: { id: true } }),
    testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "CASH" }, select: { id: true } }),
    testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EQUITY", isActive: true, isGroup: false }, select: { id: true } }),
  ]);
  await signIn(page, user);
  const fundingResponse = await page.request.post(
    new URL("/api/admin/finance/cash-movements", page.url()).toString(),
    {
      data: {
        direction: "RECEIPT",
        financeCashAccountId: cashAccount.id,
        paymentMethodId: method.id,
        counterAccountId: equityAccount.id,
        amount: "1000.00",
        reference: `E2E-FUND-${randomUUID().slice(0, 8)}`,
        notes: "رصيد افتتاحي افتراضي لحساب خزينة اختبار المشتريات",
        occurredAt: new Date().toISOString(),
      },
    },
  );
  expect(fundingResponse.status()).toBe(201);
  await expect(page.getByRole("link", { name: "المشتريات" })).toBeVisible();
  await page.goto("/dashboard/purchasing");
  await expect(page.locator("#dashboard-content").getByRole("heading", { name: "المشتريات", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "+ فاتورة شراء جديدة", exact: true }).click();
  await page.getByLabel("المورد *").selectOption(fixture.supplier.id);
  await page.getByLabel("رقم فاتورة المورد").fill(`SUP-${randomUUID().slice(0, 8)}`);
  await page.getByLabel("بحث عن صنف بالاسم أو SKU أو الباركود").fill(fixture.sku);
  await page.getByRole("button", { name: "بحث الأصناف", exact: true }).click();
  await expect(page.getByText("تم تحديث قائمة الأصناف المتاحة.", { exact: true })).toBeVisible();
  await page.getByLabel("الصنف / المتغير 1 *").selectOption(fixture.variantId);
  await page.getByLabel("الكمية *").fill("2.000");
  await page.getByLabel("تكلفة الوحدة *").fill("75.00");
  await page.getByRole("button", { name: "حفظ مسودة الفاتورة", exact: true }).click();
  await expect(page.getByText("تم إنشاء مسودة فاتورة الشراء. راجعها ثم اعتمدها لترحيل التزام المورد.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: /PUR-/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "اعتماد الفاتورة", exact: true })).toBeVisible();

  const createdInvoice = await testPrisma.purchaseInvoice.findFirstOrThrow({
    where: { supplierId: fixture.supplier.id }, orderBy: { createdAt: "desc" }, select: { id: true, number: true, total: true },
  });
  expect(createdInvoice.total.toFixed(2)).toBe("150.00");
  const invoiceRow = page.getByRole("row").filter({ hasText: createdInvoice.number });
  expect(await testPrisma.inventoryBalance.findUnique({ where: { warehouseId_variantId: { warehouseId: fixture.warehouseId, variantId: fixture.variantId } } })).toBeNull();

  await page.getByRole("button", { name: "اعتماد الفاتورة", exact: true }).click();
  await expect(page.getByText("تم اعتماد الفاتورة وترحيلها إلى حساب المورد.", { exact: true })).toBeVisible();
  await page.getByLabel("حساب الصرف").selectOption(cashAccount.id);
  await page.getByLabel("مبلغ الدفعة").fill("50.00");
  await page.getByRole("button", { name: "تسجيل الدفعة", exact: true }).click();
  await expect(page.getByText("تم تسجيل الدفعة وتحديث رصيد المورد.", { exact: true })).toBeVisible();
  await page.getByLabel("مبلغ الدفعة").fill("25.00");
  await page.getByRole("button", { name: "تسجيل الدفعة", exact: true }).click();
  await expect(page.getByText("تم تسجيل الدفعة وتحديث رصيد المورد.", { exact: true })).toBeVisible();

  await page.getByLabel(`كمية الاستلام - ${fixture.sku}`).fill("1.000");
  await page.getByRole("button", { name: "تسجيل الاستلام", exact: true }).click();
  await expect(page.getByText("تم تسجيل الاستلام وتحديث أرصدة المخزون وسجل الحركات.", { exact: true })).toBeVisible();
  await expect(invoiceRow.getByText("استلام جزئي", { exact: true })).toBeVisible();
  const partialBalance = await testPrisma.inventoryBalance.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: fixture.warehouseId, variantId: fixture.variantId } } });
  expect(partialBalance.onHand.toFixed(3)).toBe("1.000");

  await page.getByLabel(`كمية الاستلام - ${fixture.sku}`).fill("1.000");
  await page.getByRole("button", { name: "تسجيل الاستلام", exact: true }).click();
  await expect(invoiceRow.getByText("مستلمة بالكامل", { exact: true })).toBeVisible();
  const [finalInvoice, finalBalance, supplierLedger] = await Promise.all([
    testPrisma.purchaseInvoice.findUniqueOrThrow({ where: { id: createdInvoice.id }, select: { status: true } }),
    testPrisma.inventoryBalance.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: fixture.warehouseId, variantId: fixture.variantId } } }),
    testPrisma.supplierLedgerEntry.findMany({ where: { supplierId: fixture.supplier.id }, orderBy: { occurredAt: "asc" } }),
  ]);
  expect(finalInvoice.status).toBe("RECEIVED");
  expect(finalBalance.onHand.toFixed(3)).toBe("2.000");
  expect(finalBalance.movingAverageUnitCost?.toFixed(4)).toBe("75.0000");
  const inventoryResponse = await page.request.get("/api/admin/inventory");
  const inventoryBody = await inventoryResponse.json() as { data: { items: Array<{ variantId: string; movingAverageUnitCost: string | null; inventoryValue: string | null }> } };
  expect(inventoryBody.data.items.find((item) => item.variantId === fixture.variantId)).toMatchObject({
    movingAverageUnitCost: "75.0000",
    inventoryValue: "150.00",
  });
  expect(supplierLedger.map((entry) => entry.entryType)).toEqual(["INVOICE", "PAYMENT", "PAYMENT"]);
  expect(supplierLedger[0]!.amount.toFixed(2)).toBe("150.00");
  expect(supplierLedger[1]!.amount.toFixed(2)).toBe("50.00");
  expect(supplierLedger[2]!.amount.toFixed(2)).toBe("25.00");
  // The invoice, user, supplier, receipts and movements are retained as immutable audit/accounting history.
});

test("Cashier cannot view or manage purchase invoices", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "المشتريات" })).toHaveCount(0);
    await page.goto("/dashboard/purchasing");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/purchasing")).status()).toBe(403);
    expect((await page.request.post("/api/admin/purchasing", { data: {} })).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
