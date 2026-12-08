import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { testPrisma } from "../helpers/auth.test-config";

test("published products appear in the catalog, category, and product detail pages", async ({ page }) => {
  const suffix = randomUUID();
  const categoryId = `store-e2e-category-${suffix}`;
  const productId = `store-e2e-product-${suffix}`;
  const variantId = `store-e2e-variant-${suffix}`;
  const categorySlug = `store-e2e-category-${suffix}`;
  const productSlug = `store-e2e-product-${suffix}`;
  const productName = `قميص نَسَق للاختبار ${suffix.slice(0, 6)}`;

  try {
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });

    await testPrisma.category.create({
      data: {
        id: categoryId,
        name: `ملابس رجالية ${suffix.slice(0, 6)}`,
        slug: categorySlug,
        isActive: true,
      },
    });

    await testPrisma.product.create({
      data: {
        id: productId,
        name: productName,
        slug: productSlug,
        categoryId,
        basePrice: "425.00",
        isActive: true,
        isPublished: true,
      },
    });

    await testPrisma.productVariant.create({
      data: {
        id: variantId,
        productId,
        sku: `STORE-E2E-${suffix.slice(0, 8).toUpperCase()}`,
        combinationKey: `store-e2e-${suffix}`,
        isActive: true,
      },
    });

    await testPrisma.inventoryBalance.create({
      data: {
        warehouseId: warehouse.id,
        variantId,
        onHand: "4.000",
        reserved: "1.000",
        minimumQuantity: "0.000",
      },
    });

    await page.goto(`/shop?q=${encodeURIComponent(productName)}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "كل المنتجات", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(productName) })).toBeVisible();

    const productGrid = page.getByTestId("storefront-product-grid");
    const gridClass = await productGrid.getAttribute("class");
    expect(gridClass).toContain("grid-cols-2");
    expect(gridClass).toContain("md:grid-cols-3");
    expect(gridClass).toContain("lg:grid-cols-4");
    expect(gridClass).toContain("xl:grid-cols-5");

    await page.goto(`/shop/category/${categorySlug}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: `ملابس رجالية ${suffix.slice(0, 6)}`, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(productName) })).toBeVisible();

    await page.goto(`/product/${productSlug}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: productName, exact: true })).toBeVisible();
    await expect(page.getByText("متاح (٣)", { exact: true })).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: "إضافة إلى المفضلة" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "أضف إلى السلة" })).toBeEnabled();
  } finally {
    await testPrisma.inventoryBalance.deleteMany({ where: { variantId } });
    await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
    await testPrisma.product.deleteMany({ where: { id: productId } });
    await testPrisma.category.deleteMany({ where: { id: categoryId } });
  }
});
