import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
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

async function createInventoryFixture(onHand = "10.000", reserved = "2.000") {
  const suffix = randomUUID();
  const categoryId = `inv-e2e-category-${suffix}`;
  const productId = `inv-e2e-product-${suffix}`;
  const variantId = `inv-e2e-variant-${suffix}`;
  const sku = `INV-E2E-${suffix.slice(0, 8).toUpperCase()}`;
  const warehouse = await testPrisma.warehouse.findFirstOrThrow({
    where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
    select: { id: true },
  });

  await testPrisma.category.create({
    data: { id: categoryId, name: `تصنيف مخزون ${suffix.slice(0, 6)}`, slug: `inv-e2e-${suffix}`, isActive: true },
  });
  await testPrisma.product.create({
    data: {
      id: productId,
      name: `منتج اختبار المخزون ${suffix.slice(0, 6)}`,
      slug: `inv-product-${suffix}`,
      categoryId,
      basePrice: "400.00",
      isActive: true,
      isPublished: true,
    },
  });
  await testPrisma.productVariant.create({
    data: { id: variantId, productId, sku, combinationKey: `inv-e2e-${suffix}`, isActive: true },
  });
  const balance = await testPrisma.inventoryBalance.create({
    data: { warehouseId: warehouse.id, variantId, onHand, reserved, minimumQuantity: "5.000" },
  });

  return { categoryId, productId, variantId, sku, balanceId: balance.id };
}

async function cleanupInventoryFixture(fixture: Awaited<ReturnType<typeof createInventoryFixture>>, actorIds: string[]) {
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: { in: actorIds }, entityType: "INVENTORY_BALANCE", entityId: fixture.balanceId } });
  await testPrisma.inventoryBalance.deleteMany({ where: { id: fixture.balanceId } });
  await testPrisma.productVariant.deleteMany({ where: { id: fixture.variantId } });
  await testPrisma.product.deleteMany({ where: { id: fixture.productId } });
  await testPrisma.category.deleteMany({ where: { id: fixture.categoryId } });
}

test("Admin can view warehouse balances and update the minimum stock threshold", async ({ page }) => {
  const fixture = await createInventoryFixture();
  let userId: string | undefined;
  try {
    const user = await createRoleCredentialUser("admin");
    userId = user.id;
    await signIn(page, user);
    const inventoryResponse = await page.request.get("/api/admin/inventory");
    expect(inventoryResponse.status()).toBe(200);
    const inventoryPayload = await inventoryResponse.json() as {
      data: {
        items: Array<{ variantId: string; movingAverageUnitCost: string | null; inventoryValue: string | null }>;
        summary: { valuationComplete: boolean; unvaluedVariantCount: number };
      };
    };
    expect(inventoryPayload.data.items.find((item) => item.variantId === fixture.variantId)).toMatchObject({
      movingAverageUnitCost: null,
      inventoryValue: null,
    });
    expect(inventoryPayload.data.summary.valuationComplete).toBe(false);
    expect(inventoryPayload.data.summary.unvaluedVariantCount).toBeGreaterThan(0);
    await page.goto("/dashboard/inventory");
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "المخزون", exact: true })).toBeVisible();

    const row = page.getByRole("row").filter({ hasText: fixture.sku });
    await expect(row).toBeVisible();
    await expect(row).toContainText("متوفر");
    await row.getByLabel(`الحد الأدنى للمخزون - ${fixture.sku}`).fill("9");
    await row.getByRole("button", { name: "حفظ", exact: true }).click();
    await expect(page.getByText("تم تحديث الحد الأدنى وتسجيل التغيير في سجل التدقيق.")).toBeVisible();
    await expect(row).toContainText("مخزون منخفض");

    const persisted = await testPrisma.inventoryBalance.findUniqueOrThrow({ where: { id: fixture.balanceId } });
    expect(persisted.onHand.toFixed(3)).toBe("10.000");
    expect(persisted.reserved.toFixed(3)).toBe("2.000");
    expect(persisted.minimumQuantity.toFixed(3)).toBe("9.000");
  } finally {
    await cleanupInventoryFixture(fixture, userId ? [userId] : []);
    if (userId) await deleteRoleCredentialUser(userId);
  }
});

test("Cashier can view inventory but cannot change minimum stock thresholds", async ({ page }) => {
  const fixture = await createInventoryFixture();
  let userId: string | undefined;
  try {
    const user = await createRoleCredentialUser("cashier");
    userId = user.id;
    await signIn(page, user);
    await expect(page.getByRole("link", { name: "المخزون" })).toBeVisible();
    await page.goto("/dashboard/inventory");
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "المخزون", exact: true })).toBeVisible();
    await expect(page.getByLabel(`الحد الأدنى للمخزون - ${fixture.sku}`)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "تسجيل حركة مخزون", exact: true })).toHaveCount(0);

    const inventoryResponse = await page.request.get("/api/admin/inventory");
    expect(inventoryResponse.status()).toBe(200);
    const response = await page.request.patch(`/api/admin/inventory/balances/${fixture.variantId}`, {
      data: { minimumQuantity: "10.000" },
    });
    expect(response.status()).toBe(403);
    const movementResponse = await page.request.post("/api/admin/inventory/movements", {
      data: {
        variantId: fixture.variantId,
        type: "RECEIPT",
        quantity: "1.000",
        reason: "اختبار منع الكاشير",
        reference: "DENIED-STOCK-001",
      },
    });
    expect(movementResponse.status()).toBe(403);
    const reverseResponse = await page.request.post("/api/admin/inventory/movements/missing-movement/reverse", {
      data: { reason: "محاولة عكس غير مصرح بها" },
    });
    expect(reverseResponse.status()).toBe(403);
  } finally {
    await cleanupInventoryFixture(fixture, userId ? [userId] : []);
    if (userId) await deleteRoleCredentialUser(userId);
  }
});


test("Admin can record, inspect, and reverse immutable warehouse stock movements", async ({ page }) => {
  const fixture = await createInventoryFixture("0.000", "0.000");
  const user = await createRoleCredentialUser("admin");
  const reference = `GRN-E2E-${randomUUID().slice(0, 8)}`;

  await signIn(page, user);
  await page.goto("/dashboard/inventory");
  await expect(page.getByRole("heading", { name: "سجل حركات المخزون", exact: true })).toBeVisible();

  await page.getByLabel("المتغير").selectOption(fixture.variantId);
  await page.getByLabel("نوع الحركة").selectOption("RECEIPT");
  await page.getByLabel("الكمية").fill("1.250");
  await page.getByLabel("السبب").fill("استلام اختبار من المتصفح");
  await page.getByLabel("المرجع").fill(reference);
  await page.getByRole("button", { name: "تسجيل الحركة", exact: true }).click();
  await expect(page.getByText("تم تسجيل الحركة وتحديث الرصيد وسجل التدقيق.", { exact: true })).toBeVisible();

  const created = await page.request.get("/api/admin/inventory/movements");
  expect(created.ok()).toBe(true);
  const createdBody = await created.json() as { data: { movements: Array<{ id: string; reference: string; type: string; canReverse: boolean }> } };
  const movement = createdBody.data.movements.find((item) => item.reference === reference);
  expect(movement).toMatchObject({ type: "RECEIPT", canReverse: true });

  const movementRow = page.getByRole("row").filter({ hasText: reference });
  await movementRow.getByRole("button", { name: "عكس الحركة", exact: true }).click();
  await movementRow.getByPlaceholder("سبب العكس").fill("عكس استلام اختبار المتصفح بالخطأ");
  await movementRow.getByRole("button", { name: "تأكيد العكس", exact: true }).click();
  await expect(page.getByText("تم إنشاء حركة عكسية مستقلة، مع الاحتفاظ بالحركة الأصلية.", { exact: true })).toBeVisible();

  const balanceResponse = await page.request.get("/api/admin/inventory");
  const balanceBody = await balanceResponse.json() as { data: { items: Array<{ variantId: string; onHand: string; available: string }> } };
  expect(balanceBody.data.items.find((item) => item.variantId === fixture.variantId)).toMatchObject({
    onHand: "0.000",
    available: "0.000",
  });

  const ledgerResponse = await page.request.get("/api/admin/inventory/movements");
  const ledgerBody = await ledgerResponse.json() as { data: { movements: Array<{ id: string; reversalOfMovementId: string | null; reversedByMovementId: string | null }> } };
  expect(ledgerBody.data.movements.find((item) => item.id === movement!.id)?.reversedByMovementId).toBeTruthy();
  expect(ledgerBody.data.movements.some((item) => item.reversalOfMovementId === movement!.id)).toBe(true);

  // Test records are retained because the ledger and its business references are immutable.
});
