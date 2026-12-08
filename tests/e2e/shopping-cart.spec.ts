import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";
import { testPrisma } from "../helpers/auth.test-config";

async function createPublishedVariant() {
  const suffix = randomUUID();
  const categoryId = `cart-e2e-category-${suffix}`;
  const productId = `cart-e2e-product-${suffix}`;
  const variantId = `cart-e2e-variant-${suffix}`;
  const warehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } }, select: { id: true },
  });
  await testPrisma.category.create({ data: { id: categoryId, name: "تصنيف السلة", slug: `cart-e2e-category-${suffix}`, isActive: true } });
  await testPrisma.product.create({ data: {
    id: productId, name: `قميص السلة ${suffix.slice(0, 6)}`, slug: `cart-e2e-product-${suffix}`,
    categoryId, basePrice: "350.00", isActive: true, isPublished: true,
  } });
  await testPrisma.productVariant.create({ data: {
    id: variantId, productId, sku: `CART-E2E-${suffix.slice(0, 8).toUpperCase()}`,
    combinationKey: `cart-e2e-${suffix}`, priceOverride: "425.00", isActive: true,
  } });
  await testPrisma.inventoryBalance.create({ data: {
    warehouseId: warehouse.id, variantId, onHand: "6.000", reserved: "1.000", minimumQuantity: "0.000",
  } });
  return { categoryId, productId, variantId, productName: `قميص السلة ${suffix.slice(0, 6)}`, productSlug: `cart-e2e-product-${suffix}` };
}

async function addThreeAsGuest(page: Page, productSlug: string) {
  await page.goto(`/product/${productSlug}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "أضف إلى السلة" })).toBeEnabled();

  // The test fixture creates 6 on-hand and 1 reserved, so 5 units must be available.
  await expect(page.getByText("متاح (٥)", { exact: true })).toBeVisible();
  const increaseQuantity = page.getByRole("button", { name: "زيادة الكمية", exact: true });
  const quantityOutput = page.locator("main output").first();

  await expect(increaseQuantity).toBeEnabled();
  await increaseQuantity.click();
  await expect(quantityOutput).toHaveText("٢");
  await expect(increaseQuantity).toBeEnabled();
  await increaseQuantity.click();
  await expect(quantityOutput).toHaveText("٣");

  await page.getByRole("button", { name: "أضف إلى السلة", exact: true }).click();
  await expect(page.getByText("تمت إضافة المنتج إلى سلة التسوق.", { exact: true })).toBeVisible();
}

test("guest can add a product, adjust quantity, and review the cart", async ({ page }) => {
  const product = await createPublishedVariant();
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.removeItem("nasq:guest-cart:v1"));
    await addThreeAsGuest(page, product.productSlug);
    await page.goto("/cart", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: "سلة التسوق", exact: true })).toBeVisible();
    const line = page.locator("article").filter({ hasText: product.productName });
    await expect(line).toBeVisible();
    await expect(line.getByRole("spinbutton", { name: `كمية ${product.productName}`, exact: true })).toHaveValue("3");
    await expect(line.getByText("سعر الوحدة", { exact: true })).toBeVisible();
    await expect(line.getByText("إجمالي السطر", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "إتمام الشراء", exact: true })).toBeEnabled();
  } finally {
    await page.evaluate(() => localStorage.removeItem("nasq:guest-cart:v1")).catch(() => undefined);
    await testPrisma.inventoryBalance.deleteMany({ where: { variantId: product.variantId } });
    await testPrisma.productVariant.deleteMany({ where: { id: product.variantId } });
    await testPrisma.product.deleteMany({ where: { id: product.productId } });
    await testPrisma.category.deleteMany({ where: { id: product.categoryId } });
  }
});

test("guest cart merges into the customer account after sign-in", async ({ page }) => {
  const product = await createPublishedVariant();
  const user = await createRoleCredentialUser("customer");
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.removeItem("nasq:guest-cart:v1"));
    await addThreeAsGuest(page, product.productSlug);

    await page.goto("/login");
    await page.getByLabel("البريد الإلكتروني").fill(user.email);
    await page.getByLabel("كلمة المرور").fill(user.password);
    const responsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/auth/sign-in/email" && response.request().method() === "POST";
    });
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    expect((await responsePromise).ok()).toBe(true);
    await expect(page).toHaveURL(/\/account$/);

    await page.goto("/cart", { waitUntil: "domcontentloaded" });
    const line = page.locator("article").filter({ hasText: product.productName });
    await expect(line).toBeVisible();
    await expect(line.getByRole("spinbutton", { name: `كمية ${product.productName}`, exact: true })).toHaveValue("3");
    expect(await testPrisma.customerCartItem.count({ where: { cart: { userId: user.id }, variantId: product.variantId } })).toBe(1);
    expect(await page.evaluate(() => localStorage.getItem("nasq:guest-cart:v1"))).toBeNull();
  } finally {
    await deleteRoleCredentialUser(user.id);
    await testPrisma.inventoryBalance.deleteMany({ where: { variantId: product.variantId } });
    await testPrisma.productVariant.deleteMany({ where: { id: product.variantId } });
    await testPrisma.product.deleteMany({ where: { id: product.productId } });
    await testPrisma.category.deleteMany({ where: { id: product.categoryId } });
  }
});
