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

async function cleanFixtures(productId: string, categoryId: string, attributeIds: string[]) {
  await testPrisma.auditLog.deleteMany({ where: { entityType: "PRODUCT", entityId: productId } });
  await testPrisma.productVariant.deleteMany({ where: { productId } });
  await testPrisma.product.deleteMany({ where: { id: productId } });
  for (const attributeId of attributeIds) {
    await testPrisma.auditLog.deleteMany({ where: { entityType: "ATTRIBUTE", entityId: attributeId } });
    await testPrisma.attributeValue.deleteMany({ where: { attributeId } });
    await testPrisma.attribute.deleteMany({ where: { id: attributeId } });
  }
  await testPrisma.category.deleteMany({ where: { id: categoryId } });
}

test("Admin can create attributes, generate product variants, and manage SKU, barcode, and price", async ({ page }) => {
  const user = await createRoleCredentialUser("admin");
  const suffix = randomUUID().slice(0, 6);
  const categoryId = `variant-e2e-category-${randomUUID()}`;
  const productId = `variant-e2e-product-${randomUUID()}`;
  const attributeIds: string[] = [];
  const colorName = `لون ${suffix}`;
  const sizeName = `مقاس ${suffix}`;

  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف متغيرات ${suffix}`, slug: `variant-e2e-category-${randomUUID()}`, isActive: true },
  });
  await testPrisma.product.create({
    data: {
      id: productId,
      name: `قميص متغيرات ${suffix}`,
      slug: `variant-e2e-product-${randomUUID()}`,
      categoryId,
      basePrice: "450.00",
      isActive: true,
      isPublished: false,
    },
  });

  try {
    await signIn(page, user);
    await page.goto("/dashboard/products");
    const productCard = page.locator("#dashboard-content article").filter({ hasText: `قميص متغيرات ${suffix}` });
    await expect(productCard).toBeVisible();
    await productCard.getByRole("link", { name: "المتغيرات" }).click();
    await expect(page.getByRole("heading", { name: `متغيرات: قميص متغيرات ${suffix}` })).toBeVisible();

    await page.getByLabel("اسم الخاصية").fill(colorName);
    await page.getByLabel("القيم (افصل بينها بفاصلة)").fill("أسود، أبيض");
    await page.getByRole("button", { name: "إضافة خاصية" }).click();
    await expect(page.getByText("تم إنشاء الخاصية وقيمها.")).toBeVisible();

    await page.getByLabel("اسم الخاصية").fill(sizeName);
    await page.getByLabel("القيم (افصل بينها بفاصلة)").fill("M، L");
    await page.getByRole("button", { name: "إضافة خاصية" }).click();
    await expect(page.getByText(sizeName)).toBeVisible();

    const attributeRows = await testPrisma.attribute.findMany({ where: { name: { in: [colorName, sizeName] } }, select: { id: true } });
    attributeIds.push(...attributeRows.map((attribute) => attribute.id));

    await page.getByLabel("أسود").check();
    await page.getByLabel("أبيض").check();
    await page.getByLabel("M").check();
    await page.getByLabel("L").check();
    await page.getByRole("button", { name: "توليد التركيبات المحددة" }).click();
    await expect(page.getByRole("status")).toContainText("تم إنشاء 4 متغيرات جديدة");
    await expect(page.locator("#dashboard-content article")).toHaveCount(4);

    const listResponse = await page.request.get(`/api/admin/products/${productId}/variants`);
    expect(listResponse.ok()).toBe(true);
    const body = await listResponse.json() as { data: { variants: Array<{ id: string; sku: string; attributes: unknown[] }> } };
    expect(body.data.variants).toHaveLength(4);
    expect(new Set(body.data.variants.map((variant) => variant.sku)).size).toBe(4);
    expect(body.data.variants.every((variant) => variant.attributes.length === 2)).toBe(true);

    const first = body.data.variants[0];
    const second = body.data.variants[1];
    const update = await page.request.patch(`/api/admin/products/${productId}/variants/${first.id}`, {
      data: { barcode: "6229876543210", priceOverride: "399.5" },
    });
    expect(update.ok()).toBe(true);
    const duplicateBarcode = await page.request.patch(`/api/admin/products/${productId}/variants/${second.id}`, {
      data: { barcode: "6229876543210" },
    });
    expect(duplicateBarcode.status()).toBe(409);

    const repeatGenerate = await page.request.post(`/api/admin/products/${productId}/variants`, {
      data: {
        axes: [
          { attributeId: attributeIds[0], valueIds: (await testPrisma.attributeValue.findMany({ where: { attributeId: attributeIds[0] }, select: { id: true } })).map((value) => value.id) },
          { attributeId: attributeIds[1], valueIds: (await testPrisma.attributeValue.findMany({ where: { attributeId: attributeIds[1] }, select: { id: true } })).map((value) => value.id) },
        ],
      },
    });
    expect(repeatGenerate.ok()).toBe(true);
    expect((await repeatGenerate.json()).data.result.createdCount).toBe(0);

    const materialResponse = await page.request.post("/api/admin/attributes", {
      data: { name: `خامة ${suffix}`, values: ["قطن", "كتان"] },
    });
    expect(materialResponse.status()).toBe(201);
    const materialBody = await materialResponse.json() as { data: { attribute: { id: string } } };
    const materialId = materialBody.data.attribute.id;
    attributeIds.push(materialId);
    const materialValues = await testPrisma.attributeValue.findMany({ where: { attributeId: materialId }, select: { id: true } });
    const changedDimensions = await page.request.post(`/api/admin/products/${productId}/variants`, {
      data: {
        axes: [
          { attributeId: attributeIds[0], valueIds: (await testPrisma.attributeValue.findMany({ where: { attributeId: attributeIds[0] }, select: { id: true } })).map((value) => value.id) },
          { attributeId: attributeIds[1], valueIds: (await testPrisma.attributeValue.findMany({ where: { attributeId: attributeIds[1] }, select: { id: true } })).map((value) => value.id) },
          { attributeId: materialId, valueIds: materialValues.map((value) => value.id) },
        ],
      },
    });
    expect(changedDimensions.status()).toBe(409);
  } finally {
    const createdAttributes = await testPrisma.attribute.findMany({ where: { name: { in: [colorName, sizeName] } }, select: { id: true } });
    await cleanFixtures(productId, categoryId, Array.from(new Set([...attributeIds, ...createdAttributes.map((attribute) => attribute.id)])));
    await deleteRoleCredentialUser(user.id);
  }
});

test("Cashier cannot access product variant administration", async ({ page }) => {
  const user = await createRoleCredentialUser("cashier");
  const categoryId = `variant-denial-category-${randomUUID()}`;
  const productId = `variant-denial-product-${randomUUID()}`;
  await testPrisma.category.create({
    data: { id: categoryId, name: "تصنيف صلاحيات المتغيرات", slug: `variant-denial-${randomUUID()}`, isActive: true },
  });
  await testPrisma.product.create({
    data: { id: productId, name: "منتج صلاحيات المتغيرات", slug: `variant-denial-product-${randomUUID()}`, categoryId, basePrice: "100.00" },
  });

  try {
    await signIn(page, user, "/dashboard/pos");
    await page.goto(`/dashboard/products/${productId}/variants`);
    await expect(page).toHaveURL(/\/forbidden$/);
    expect((await page.request.get("/api/admin/attributes")).status()).toBe(403);
    expect((await page.request.get(`/api/admin/products/${productId}/variants`)).status()).toBe(403);
  } finally {
    await cleanFixtures(productId, categoryId, []);
    await deleteRoleCredentialUser(user.id);
  }
});
