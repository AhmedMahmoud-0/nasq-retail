import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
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

test("Cashier searches, browses, selects a variant, and scans a barcode", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  const suffix = randomUUID();
  const categoryId = `pos-e2e-category-${suffix}`;
  const searchProductId = `pos-e2e-search-product-${suffix}`;
  const browseProductId = `pos-e2e-browse-product-${suffix}`;
  const barcodeProductId = `pos-e2e-barcode-product-${suffix}`;
  const searchVariantId = `pos-e2e-search-variant-${suffix}`;
  const emptyVariantId = `pos-e2e-empty-variant-${suffix}`;
  const browseVariantId = `pos-e2e-browse-variant-${suffix}`;
  const barcodeVariantId = `pos-e2e-barcode-variant-${suffix}`;
  const searchSku = `POS-SEARCH-${suffix.slice(0, 6).toUpperCase()}`;
  const browseSku = `POS-BROWSE-${suffix.slice(0, 6).toUpperCase()}`;
  const barcodeSku = `POS-SCAN-${suffix.slice(0, 6).toUpperCase()}`;
  const barcode = `622${suffix.replace(/-/g, "").slice(0, 10)}`;
  let warehouseId: string | undefined;
  let createdCategory = false;

  try {
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });
    warehouseId = warehouse.id;

    await testPrisma.category.create({
      data: {
        id: categoryId,
        name: `تصنيف اختبار POS ${suffix.slice(0, 6)}`,
        slug: `pos-e2e-category-${suffix}`,
        isActive: true,
      },
    });
    createdCategory = true;

    await testPrisma.product.createMany({
      data: [
        {
          id: searchProductId,
          name: `قميص البحث ${suffix.slice(0, 6)}`,
          slug: `pos-e2e-search-product-${suffix}`,
          categoryId,
          basePrice: "375.00",
          isActive: true,
          isPublished: false,
        },
        {
          id: browseProductId,
          name: `بنطال التصفح ${suffix.slice(0, 6)}`,
          slug: `pos-e2e-browse-product-${suffix}`,
          categoryId,
          basePrice: "420.00",
          isActive: true,
          isPublished: false,
        },
        {
          id: barcodeProductId,
          name: `جاكيت الباركود ${suffix.slice(0, 6)}`,
          slug: `pos-e2e-barcode-product-${suffix}`,
          categoryId,
          basePrice: "650.00",
          isActive: true,
          isPublished: false,
        },
      ],
    });

    await testPrisma.productVariant.createMany({
      data: [
        { id: searchVariantId, productId: searchProductId, sku: searchSku, combinationKey: `pos-search-${suffix}`, isActive: true },
        { id: emptyVariantId, productId: searchProductId, sku: `${searchSku}-EMPTY`, combinationKey: `pos-empty-${suffix}`, isActive: true },
        { id: browseVariantId, productId: browseProductId, sku: browseSku, combinationKey: `pos-browse-${suffix}`, isActive: true },
        { id: barcodeVariantId, productId: barcodeProductId, sku: barcodeSku, barcode, combinationKey: `pos-barcode-${suffix}`, isActive: true },
      ],
    });

    await testPrisma.inventoryBalance.createMany({
      data: [
        { warehouseId: warehouse.id, variantId: searchVariantId, onHand: "5.000", reserved: "1.000", minimumQuantity: "0.000" },
        { warehouseId: warehouse.id, variantId: browseVariantId, onHand: "3.000", reserved: "0.000", minimumQuantity: "0.000" },
        { warehouseId: warehouse.id, variantId: barcodeVariantId, onHand: "2.000", reserved: "0.000", minimumQuantity: "0.000" },
      ],
    });

    await signIn(page, user);
    await expect(page).toHaveURL(/\/dashboard\/pos$/, { timeout: 10_000 });
    await page.goto("/dashboard/pos");
    const posContent = page.locator("#dashboard-content");
    await expect(posContent.getByRole("heading", { name: "نقطة البيع" })).toBeVisible();
    const initialSessionResponse = await page.request.get(new URL("/api/pos/session", page.url()).toString());
    expect(initialSessionResponse.status()).toBe(200);
    const initialSessionBody = await initialSessionResponse.json() as { data?: { session: unknown; cashAccounts: Array<{ id: string; name: string }> } };
    expect(initialSessionBody.data?.session).toBeNull();
    const openingCashAccount = initialSessionBody.data?.cashAccounts?.[0];
    expect(openingCashAccount).toBeTruthy();
    await page.getByLabel("خزينة الوردية").selectOption(openingCashAccount!.id);
    await page.getByLabel("الرصيد الافتتاحي النقدي").fill("250.00");
    await page.getByRole("button", { name: "فتح الوردية" }).click();
    await expect(posContent.getByTestId("pos-active-session")).toContainText("الوردية الحالية");
    await expect(posContent.getByRole("heading", { name: "المنتجات" })).toBeVisible();
    const duplicateOpenResponse = await page.request.post(new URL("/api/pos/session/open", page.url()).toString(), {
      data: { cashAccountId: openingCashAccount!.id, openingFloat: "250.00" },
    });
    expect(duplicateOpenResponse.status()).toBe(409);

    // Search by SKU, then choose the available variant from the variant selector.
    const searchInput = page.getByLabel("البحث عن منتج");
    await searchInput.fill(searchSku);
    const searchProductCard = page.getByRole("button", { name: new RegExp(`اختيار قميص البحث ${suffix.slice(0, 6)}`) });
    await expect(searchProductCard).toBeVisible();
    const variantDialog = page.getByRole("dialog");
    const searchVariantOption = variantDialog.getByTestId(`pos-variant-option-${searchVariantId}`);
    await searchProductCard.click();
    await expect(variantDialog).toBeVisible();
    await expect(variantDialog.getByText("المتاح: 4.000")).toBeVisible();
    await searchVariantOption.click();
    await expect(variantDialog).toBeHidden();

    // Re-adding the same variant must increment the existing cart line, not create a duplicate.
    const productName = `قميص البحث ${suffix.slice(0, 6)}`;
    const searchCartLine = page.getByTestId("pos-cart-line").filter({ hasText: searchSku });
    await expect(page.getByRole("region", { name: "سلة البيع" })).toBeVisible();
    await expect(searchCartLine.getByTestId("pos-cart-line-quantity")).toHaveText("1");
    await searchProductCard.click();
    await expect(variantDialog).toBeVisible();
    await searchVariantOption.click();
    await expect(variantDialog).toBeHidden();
    await expect(searchCartLine.getByTestId("pos-cart-line-quantity")).toHaveText("2");

    // Quantity cannot exceed stock, and percentage discounts update the line and cart summaries.
    await page.getByRole("button", { name: `زيادة كمية ${productName}` }).click();
    await page.getByRole("button", { name: `زيادة كمية ${productName}` }).click();
    await expect(searchCartLine.getByTestId("pos-cart-line-quantity")).toHaveText("4");
    await expect(page.getByRole("button", { name: `زيادة كمية ${productName}` })).toBeDisabled();
    await page.getByRole("spinbutton", { name: `خصم ${productName}` }).fill("10");
    await expect(page.getByText("إجمالي الخصومات")).toBeVisible();
    await expect(page.getByText("صافي السلة")).toBeVisible();

    // Clear the search, narrow to the fixture category, and pick another product by browsing.
    await searchInput.fill("");
    await page.getByRole("button", { name: new RegExp(`تصنيف اختبار POS ${suffix.slice(0, 6)}`) }).click();
    const browseProductCard = page.getByRole("button", { name: new RegExp(`اختيار بنطال التصفح ${suffix.slice(0, 6)}`) });
    await expect(browseProductCard).toBeVisible();
    await browseProductCard.click();
    await expect(page.getByText(browseSku)).toBeVisible();

    // A USB scanner behaves like a keyboard and sends Enter after the barcode.
    await searchInput.fill(barcode);
    await searchInput.press("Enter");
    await expect(page.getByRole("status")).toContainText(`تمت إضافة جاكيت الباركود ${suffix.slice(0, 6)}`);
    await expect(page.getByText(barcodeSku)).toBeVisible();

    // Checkout options remain available to cashiers without exposing finance administration.
    const paymentOptionsResponse = await page.request.get(new URL("/api/pos/payment-options", page.url()).toString());
    expect(paymentOptionsResponse.status()).toBe(200);
    const paymentOptionsBody = await paymentOptionsResponse.json() as {
      data?: {
        cashAccounts?: Array<{ id: string; type: "CASH" | "BANK"; balance?: unknown; chartAccountId?: unknown; chartAccount?: unknown }>;
        paymentMethods?: Array<{ id: string; code: string; name: string; requiresReference: boolean }>;
      };
    };
    expect(paymentOptionsBody.data?.cashAccounts?.length).toBeGreaterThan(0);
    expect(paymentOptionsBody.data?.cashAccounts?.[0]).not.toHaveProperty("balance");
    expect(paymentOptionsBody.data?.cashAccounts?.[0]).not.toHaveProperty("chartAccountId");
    expect(paymentOptionsBody.data?.cashAccounts?.[0]).not.toHaveProperty("chartAccount");
    await page.getByRole("button", { name: "إتمام البيع والتحصيل" }).click();
    const checkoutDialog = page.getByRole("dialog");
    await expect(checkoutDialog.getByRole("heading", { name: "إتمام البيع والتحصيل" })).toBeVisible();
    const paymentMethodSelect = checkoutDialog.getByLabel("طريقة الدفع");
    const cashAccountSelect = checkoutDialog.getByLabel("حساب التحصيل");
    await expect(paymentMethodSelect).toBeVisible();
    await expect(cashAccountSelect).toBeVisible();
    const cashMethod = paymentOptionsBody.data?.paymentMethods?.find((method) => method.code === "CASH");
    const cardMethod = paymentOptionsBody.data?.paymentMethods?.find((method) => method.code === "CARD");
    const cashAccount = paymentOptionsBody.data?.cashAccounts?.find((account) => account.type === "CASH");
    const bankAccount = paymentOptionsBody.data?.cashAccounts?.find((account) => account.type === "BANK");
    expect(cashMethod).toBeTruthy();
    expect(cardMethod).toBeTruthy();
    expect(cashAccount).toBeTruthy();
    expect(bankAccount).toBeTruthy();
    await expect(paymentMethodSelect).toHaveValue(cashMethod!.id);
    await expect(cashAccountSelect).toHaveValue(cashAccount!.id);
    await paymentMethodSelect.selectOption(cardMethod!.id);
    await expect(cashAccountSelect).toHaveValue(bankAccount!.id);
    await expect(checkoutDialog.getByLabel("مرجع الدفع")).toBeVisible();
    await paymentMethodSelect.selectOption(cashMethod!.id);
    await expect(cashAccountSelect).toHaveValue(cashAccount!.id);
    await expect(checkoutDialog.getByLabel("مرجع الدفع")).toHaveCount(0);
    await checkoutDialog.getByRole("button", { name: "العودة إلى السلة" }).click();

    // Close the cashier session and verify the actual-versus-expected reconciliation.
    await page.getByRole("button", { name: "إغلاق الوردية" }).click();
    const closeSessionDialog = page.getByRole("dialog", { name: "إغلاق الوردية" });
    await expect(closeSessionDialog).toBeVisible();
    await closeSessionDialog.getByLabel("النقدية الفعلية").fill("250.00");
    await closeSessionDialog.getByRole("button", { name: "تأكيد إغلاق الوردية" }).click();
    await expect(posContent.getByTestId("pos-open-session")).toBeVisible();
    const closedSessionResponse = await page.request.get(new URL("/api/pos/session", page.url()).toString());
    expect(closedSessionResponse.status()).toBe(200);
    const closedSessionBody = await closedSessionResponse.json() as { data?: { session: unknown } };
    expect(closedSessionBody.data?.session).toBeNull();

    // Sales history is a separate read-only workspace, protected by its own permission.
    await page.goto("/dashboard/pos/sales");
    const historyContent = page.locator("#dashboard-content");
    await expect(historyContent.getByRole("heading", { name: "سجل مبيعات POS" })).toBeVisible();
    expect((await page.request.get(new URL("/api/pos/sales", page.url()).toString())).status()).toBe(200);

    // POS access is separate from the administrator-only catalog and finance APIs.
    expect((await page.request.get(new URL("/api/admin/products", page.url()).toString())).status()).toBe(403);
    expect((await page.request.get(new URL("/api/pos/catalog", page.url()).toString())).status()).toBe(200);
  } finally {
    if (warehouseId) {
      await testPrisma.inventoryBalance.deleteMany({
        where: { warehouseId, variantId: { in: [searchVariantId, emptyVariantId, browseVariantId, barcodeVariantId] } },
      });
    }
    await testPrisma.productVariant.deleteMany({ where: { id: { in: [searchVariantId, emptyVariantId, browseVariantId, barcodeVariantId] } } });
    await testPrisma.product.deleteMany({ where: { id: { in: [searchProductId, browseProductId, barcodeProductId] } } });
    if (createdCategory) await testPrisma.category.deleteMany({ where: { id: categoryId } });
    await testPrisma.posCashierSession.deleteMany({ where: { cashierUserId: user.id } });
    await deleteRoleCredentialUser(user.id);
  }
});

test("Customer cannot open the POS workspace or catalog API", async ({ page }) => {
  const user = await createRoleCredentialUser("customer");
  try {
    await signIn(page, user);
    await expect(page).toHaveURL(/\/account$/, { timeout: 10_000 });
    await page.goto("/dashboard/pos");
    await expect(page).toHaveURL(/\/forbidden$/);
    await page.goto("/dashboard/pos/sales");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get(new URL("/api/pos/sales", page.url()).toString())).status()).toBe(403);
    expect((await page.request.get(new URL("/api/pos/sales/unknown-sale", page.url()).toString())).status()).toBe(403);
    expect((await page.request.get(new URL("/api/pos/catalog", page.url()).toString())).status()).toBe(403);
    expect((await page.request.get(new URL("/api/pos/payment-options", page.url()).toString())).status()).toBe(403);
    expect((await page.request.get(new URL("/api/pos/session", page.url()).toString())).status()).toBe(403);
    expect((await page.request.post(new URL("/api/pos/session/open", page.url()).toString(), { data: {} })).status()).toBe(403);
    expect((await page.request.post(new URL("/api/pos/session/close", page.url()).toString(), { data: {} })).status()).toBe(403);
    expect((await page.request.post(new URL("/api/pos/checkout", page.url()).toString(), { data: {} })).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});
