import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { testPrisma } from "../helpers/auth.test-config";

test("customer can register, keep the customer session across the store, and manage a delivery address", async ({ page }) => {
  const email = `nasq-customer-e2e-${randomUUID()}@example.test`;
  const password = "Nasq-Customer-Password-2026!";
  let userId: string | null = null;
  const suffix = randomUUID();
  const categoryId = `customer-e2e-category-${suffix}`;
  const productId = `customer-e2e-product-${suffix}`;
  const variantId = `customer-e2e-variant-${suffix}`;
  const productSlug = `customer-e2e-product-${suffix}`;

  try {
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });
    await testPrisma.category.create({ data: { id: categoryId, name: "تصنيف اختبار العملاء", slug: `customer-e2e-category-${suffix}`, isActive: true } });
    await testPrisma.product.create({ data: { id: productId, name: "منتج مفضل للاختبار", slug: productSlug, categoryId, basePrice: "250.00", isActive: true, isPublished: true } });
    await testPrisma.productVariant.create({ data: { id: variantId, productId, sku: `CUSTOMER-E2E-${suffix.slice(0, 8).toUpperCase()}`, combinationKey: `customer-e2e-${suffix}`, isActive: true } });
    await testPrisma.inventoryBalance.create({ data: { warehouseId: warehouse.id, variantId, onHand: "5.000", reserved: "1.000", minimumQuantity: "0.000" } });

    await page.goto(`/product/${productSlug}`);
    const guestFavorite = page.getByRole("main").getByRole("button", { name: "إضافة إلى المفضلة" });
    await expect(guestFavorite).toBeEnabled();
    await guestFavorite.click();
    await expect(page.getByRole("main").getByRole("button", { name: "إزالة من المفضلة" })).toHaveAttribute("aria-pressed", "true");

    await page.goto("/register");
    await page.getByLabel("الاسم بالكامل").fill("عميل نَسَق للاختبار");
    await page.getByLabel("البريد الإلكتروني").fill(email);
    await page.getByLabel("رقم الهاتف").fill("01012345678");
    await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
    await page.getByLabel("تأكيد كلمة المرور").fill(password);
    await page.getByRole("button", { name: "إنشاء حساب العميل" }).click();

    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { name: "مرحبًا، عميل نَسَق للاختبار" })).toBeVisible();

    const user = await testPrisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    userId = user.id;
    const roles = await testPrisma.userRole.findMany({ where: { userId }, select: { role: { select: { key: true } } } });
    expect(roles.map((assignment) => assignment.role.key)).toEqual(["customer"]);
    expect(await testPrisma.customerFavorite.count({ where: { userId, productId } })).toBe(1);

    await page.goto("/");
    await expect(page.getByRole("link", { name: "حسابي" })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/forbidden$/);

    await page.goto("/account/favorites");
    await expect(page.getByText("منتج مفضل للاختبار", { exact: true })).toBeVisible();
    await expect(page.getByText("متاح (٤)", { exact: true })).toBeVisible();

    await page.goto("/account/settings");
    await expect(page.getByRole("heading", { name: "تغيير كلمة المرور" })).toBeVisible();

    await page.goto("/account/addresses");
    await page.getByLabel("اسم العنوان").fill("المنزل");
    await page.getByLabel("اسم المستلم").fill("عميل نَسَق للاختبار");
    await page.getByLabel("رقم الهاتف").fill("01012345678");
    await page.getByLabel("المحافظة").fill("القاهرة");
    await page.getByLabel("المدينة").fill("مدينة نصر");
    await page.getByLabel("الشارع والعنوان بالتفصيل").fill("شارع الاختبار 10");
    await page.getByRole("button", { name: "إضافة العنوان" }).click();
    await expect(page.getByText("العنوان الافتراضي", { exact: true })).toBeVisible();
    await expect(page.getByText("شارع الاختبار 10", { exact: true })).toBeVisible();
  } finally {
    if (userId) await testPrisma.user.deleteMany({ where: { id: userId } });
    else await testPrisma.user.deleteMany({ where: { email } });
    await testPrisma.inventoryBalance.deleteMany({ where: { variantId } });
    await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
    await testPrisma.product.deleteMany({ where: { id: productId } });
    await testPrisma.category.deleteMany({ where: { id: categoryId } });
  }
});
