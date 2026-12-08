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
  await expect(page).toHaveURL(new RegExp(`${expectedDestination.replaceAll("/", "\\/")}$`));
}

test("Admin can manage product data, images, activation, and publication", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const categoryId = `product-e2e-${randomUUID()}`;
  let productId: string | null = null;

  await testPrisma.category.create({
    data: {
      id: categoryId,
      name: "تصنيف منتجات الاختبار",
      slug: `product-e2e-${randomUUID()}`,
      isActive: true,
    },
  });

  try {
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "المنتجات" })).toBeVisible();
    await page.goto("/dashboard/products");
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "المنتجات", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "إضافة منتج" }).click();
    const productName = `قميص E2E ${randomUUID().slice(0, 6)}`;
    await page.getByLabel("اسم المنتج *").fill(productName);
    await page.getByLabel("التصنيف *").selectOption(categoryId);
    await page.getByLabel("السعر الأساسي (جنيه مصري) *").fill("425.75");
    await page.getByLabel("وصف المنتج").fill("وصف المنتج من اختبار المتصفح");

    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jcY8AAAAASUVORK5CYII=", "base64");
    await page.locator('input[type="file"][accept="image/png,image/jpeg,image/webp"]').setInputFiles({ name: "product.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "حفظ المنتج" }).click();

    const productCard = page.locator("article").filter({ hasText: productName });
    await expect(productCard).toBeVisible();
    const listingResponse = await page.request.get("/api/admin/products");
    expect(listingResponse.ok()).toBe(true);
    const listingBody = await listingResponse.json() as { data: { products: Array<{ id: string; name: string; basePrice: string; images: Array<{ id: string }> }> } };
    const createdProduct = listingBody.data.products.find((item) => item.name === productName);
    expect(createdProduct).toBeTruthy();
    productId = createdProduct!.id;
    expect(createdProduct!.basePrice).toBe("425.75");
    expect(createdProduct!.images).toHaveLength(1);
    const imageId = createdProduct!.images[0].id;

    expect((await page.request.get(`/api/admin/products/${productId}/images/${imageId}`)).status()).toBe(200);
    expect((await page.request.get(`/api/catalog/products/${productId}/images/${imageId}`)).status()).toBe(404);

    await productCard.getByRole("button", { name: "نشر", exact: true }).click();
    await expect(productCard.getByText("منشور", { exact: true })).toBeVisible();
    expect((await page.request.get(`/api/catalog/products/${productId}/images/${imageId}`)).status()).toBe(200);

    await productCard.getByRole("button", { name: "إيقاف", exact: true }).click();
    await expect(productCard.getByText("غير نشط", { exact: true })).toBeVisible();
    expect((await page.request.get(`/api/catalog/products/${productId}/images/${imageId}`)).status()).toBe(404);
    expect((await page.request.get(`/api/admin/products/${productId}/images/${imageId}`)).status()).toBe(200);
  } finally {
    if (productId) {
      await testPrisma.auditLog.deleteMany({ where: { entityType: "PRODUCT", entityId: productId } });
      await testPrisma.product.deleteMany({ where: { id: productId } });
    }
    await testPrisma.category.deleteMany({ where: { id: categoryId } });
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot open product administration or its API", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  try {
    await signIn(page, user, "/dashboard/pos");
    await expect(page.getByRole("link", { name: "المنتجات" })).toHaveCount(0);
    await page.goto("/dashboard/products");
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/products")).status()).toBe(403);
    expect((await page.request.get("/api/admin/products/export")).status()).toBe(403);
    expect((await page.request.post("/api/admin/products/import", { multipart: { file: { name: "empty.csv", mimeType: "text/csv", buffer: Buffer.from("name,category_slug,base_price\n") } } })).status()).toBe(403);
  } finally {
    await deleteRoleCredentialUser(user.id);
  }
});

test("Admin can search, filter, sort, inspect variant publication data, and import/export CSV", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const suffix = randomUUID().slice(0, 8);
  const categoryId = `product-admin-${suffix}`;
  const categorySlug = `product-admin-${suffix}`;
  const productIds: string[] = [];

  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف إدارة ${suffix}`, slug: categorySlug, isActive: true },
  });

  const activeProduct = await testPrisma.product.create({
    data: {
      name: `قميص بحث ${suffix}`,
      slug: `shirt-search-${suffix}`,
      description: "منتج لاختبار البحث والترتيب",
      categoryId,
      basePrice: "200.00",
      isActive: true,
      isPublished: false,
    },
    select: { id: true },
  });
  productIds.push(activeProduct.id);

  const inactiveProduct = await testPrisma.product.create({
    data: {
      name: `حذاء بحث ${suffix}`,
      slug: `shoe-search-${suffix}`,
      categoryId,
      basePrice: "100.00",
      isActive: false,
      isPublished: false,
    },
    select: { id: true },
  });
  productIds.push(inactiveProduct.id);

  try {
    await signIn(page, user);
    await page.goto("/dashboard/products");

    const searchInput = page.getByRole("searchbox", { name: "البحث" });
    await searchInput.fill(`قميص بحث ${suffix}`);
    await expect(page.locator("#dashboard-content article")).toHaveCount(1);
    await expect(page.locator("#dashboard-content article").getByText(`قميص بحث ${suffix}`)).toBeVisible();

    await searchInput.fill("");
    await page.getByLabel("التصنيف").selectOption(categoryId);
    const cards = page.locator("#dashboard-content article");
    await expect(cards).toHaveCount(2);
    await page.getByLabel("الترتيب").selectOption("price_asc");
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText(`حذاء بحث ${suffix}`);

    await page.getByLabel("الحالة").selectOption("inactive");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(`حذاء بحث ${suffix}`);

    await page.getByLabel("الحالة").selectOption("all");
    await page.getByLabel("التصنيف").selectOption("all");
    await page.getByLabel("الترتيب").selectOption("updated_desc");
    const activeCard = cards.filter({ hasText: `قميص بحث ${suffix}` });
    await activeCard.getByRole("button", { name: "عرض بيانات المتغيرات وحالة النشر" }).click();
    await expect(activeCard.getByText("لم تُنشأ متغيرات لهذا المنتج بعد.")).toBeVisible();

    const templateResponse = await page.request.get("/api/admin/products/export?template=1");
    expect(templateResponse.ok()).toBe(true);
    expect(await templateResponse.text()).toContain("name,description,category_slug,base_price,is_active,is_published");

    const exportResponse = await page.request.get("/api/admin/products/export");
    expect(exportResponse.ok()).toBe(true);
    expect(await exportResponse.text()).toContain(`قميص بحث ${suffix}`);

    const importedName = `منتج CSV ${suffix}`;
    const validCsv = [
      "name,description,category_slug,base_price,is_active,is_published",
      `"${importedName}","وصف, مستورد",${categorySlug},128.50,true,false`,
    ].join("\r\n");
    await page.locator("#products-csv-file").setInputFiles({
      name: "products.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(validCsv, "utf8"),
    });
    await page.getByRole("button", { name: "استيراد CSV" }).click();
    await expect(page.getByRole("status")).toContainText("تم استيراد 1 منتج بنجاح");
    const importedProduct = await testPrisma.product.findFirst({ where: { name: importedName }, select: { id: true } });
    expect(importedProduct).toBeTruthy();
    productIds.push(importedProduct!.id);
    await expect(page.locator("#dashboard-content article").filter({ hasText: importedName })).toBeVisible();

    const invalidName = `منتج CSV مرفوض ${suffix}`;
    const rolledBackName = `منتج CSV يجب التراجع عنه ${suffix}`;
    const invalidResponse = await page.request.post("/api/admin/products/import", {
      multipart: {
        file: {
          name: "invalid.csv",
          mimeType: "text/csv",
          buffer: Buffer.from([
            "name,category_slug,base_price,is_active,is_published",
            `${rolledBackName},${categorySlug},20,true,false`,
            `${invalidName},${categorySlug},20,false,true`,
          ].join("\r\n"), "utf8"),
        },
      },
    });
    expect(invalidResponse.status()).toBe(400);
    expect(await testPrisma.product.count({ where: { name: { in: [invalidName, rolledBackName] } } })).toBe(0);
  } finally {
    const relatedProducts = await testPrisma.product.findMany({ where: { categoryId }, select: { id: true } });
    const cleanupIds = Array.from(new Set([...productIds, ...relatedProducts.map((product) => product.id)]));
    await testPrisma.auditLog.deleteMany({ where: { entityType: "PRODUCT", entityId: { in: cleanupIds } } });
    await testPrisma.product.deleteMany({ where: { id: { in: cleanupIds } } });
    await testPrisma.category.deleteMany({ where: { id: categoryId } });
    await deleteRoleCredentialUser(user.id);
  }
});
