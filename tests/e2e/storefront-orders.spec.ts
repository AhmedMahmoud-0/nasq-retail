import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createRoleCredentialUser, deleteRoleCredentialUser } from "../helpers/role-fixtures";
import { testPrisma } from "../helpers/auth.test-config";

type GuestOrderFixture = {
  categoryId: string;
  productId: string;
  variantId: string;
  balanceId: string;
  shippingId: string;
  orderId: string;
  orderNumber: string;
};

async function createGuestOrder(page: Page): Promise<GuestOrderFixture> {
  const suffix = randomUUID();
  const categoryId = `store-orders-e2e-category-${suffix}`;
  const productId = `store-orders-e2e-product-${suffix}`;
  const variantId = `store-orders-e2e-variant-${suffix}`;
  const shippingId = `store-orders-e2e-shipping-${suffix}`;
  const idempotencyKey = randomUUID();
  let balanceId: string | null = null;
  let orderId: string | null = null;
  let orderNumber: string | null = null;

  try {
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });
    await testPrisma.category.create({ data: {
      id: categoryId,
      name: `تصنيف طلبات المتجر ${suffix.slice(0, 6)}`,
      slug: `store-orders-e2e-category-${suffix}`,
      isActive: true,
    } });
    await testPrisma.product.create({ data: {
      id: productId,
      name: `قميص تتبع الطلب ${suffix.slice(0, 6)}`,
      slug: `store-orders-e2e-product-${suffix}`,
      categoryId,
      basePrice: "460.00",
      isActive: true,
      isPublished: true,
    } });
    await testPrisma.productVariant.create({ data: {
      id: variantId,
      productId,
      sku: `WEB-TRACK-${suffix.slice(0, 8).toUpperCase()}`,
      combinationKey: `store-orders-e2e-${suffix}`,
      priceOverride: "475.00",
      isActive: true,
    } });
    const balance = await testPrisma.inventoryBalance.create({ data: {
      warehouseId: warehouse.id,
      variantId,
      onHand: "5.000",
      reserved: "0.000",
      minimumQuantity: "0.000",
      movingAverageUnitCost: "180.0000",
    } });
    balanceId = balance.id;
    await testPrisma.storefrontShippingOption.create({ data: {
      id: shippingId,
      name: "شحن اختبار متابعة الطلب",
      fee: "45.00",
      coveredGovernorates: ["القاهرة"],
      isActive: true,
    } });
    const pageUrl = page.url() || "http://localhost:3000/";
    const response = await page.request.post(new URL("/api/checkout", pageUrl).toString(), {
      data: {
        idempotencyKey,
        items: [{ variantId, quantity: 2, expectedUnitPrice: "475.00" }],
        addressId: null,
        customerName: "عميل تتبع الطلب",
        phone: "01012345678",
        email: "store-orders-e2e@example.test",
        governorate: "القاهرة",
        city: "مدينة نصر",
        district: "الحي السابع",
        streetAddress: "شارع تتبع الطلب 12",
        buildingNumber: "8",
        floor: "2",
        apartment: "5",
        landmark: "بجوار الاختبار",
        deliveryNotes: "اتصل قبل الوصول",
        shippingOptionId: shippingId,
        expectedShippingFee: "45.00",
        paymentOptionCode: "CASH_ON_DELIVERY",
      },
    });
    expect(response.status()).toBe(201);
    const payload = await response.json() as { data: { order: { id: string; number: string } } };
    orderId = payload.data.order.id;
    orderNumber = payload.data.order.number;
    return {
      categoryId,
      productId,
      variantId,
      balanceId: balance.id,
      shippingId,
      orderId: payload.data.order.id,
      orderNumber: payload.data.order.number,
    };
  } catch (error) {
    if (!orderId) {
      const previous = await testPrisma.storefrontOrder.findUnique({ where: { idempotencyKey }, select: { id: true, number: true } });
      orderId = previous?.id ?? null;
      orderNumber = previous?.number ?? null;
    }
    const hasLedgerMovements = orderNumber
      ? (await testPrisma.stockMovement.count({ where: { reference: orderNumber } })) > 0
      : false;
    if (!hasLedgerMovements) {
      if (orderId) await testPrisma.storefrontOrder.deleteMany({ where: { id: orderId } });
      await testPrisma.storefrontShippingOption.deleteMany({ where: { id: shippingId } });
      if (balanceId) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
      await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
      await testPrisma.product.deleteMany({ where: { id: productId } });
      await testPrisma.category.deleteMany({ where: { id: categoryId } });
    }
    throw error;
  }
}

async function cleanupGuestOrder(fixture: GuestOrderFixture | null): Promise<boolean> {
  if (!fixture) return false;
  const hasLedgerMovements = (await testPrisma.stockMovement.count({ where: { reference: fixture.orderNumber } })) > 0;
  if (hasLedgerMovements) {
    // Preserve the order's parent records and the actor user referenced by its immutable ledger entries.
    return true;
  }
  await testPrisma.storefrontOrder.deleteMany({ where: { id: fixture.orderId } });
  await testPrisma.storefrontShippingOption.deleteMany({ where: { id: fixture.shippingId } });
  await testPrisma.inventoryBalance.deleteMany({ where: { id: fixture.balanceId } });
  await testPrisma.productVariant.deleteMany({ where: { id: fixture.variantId } });
  await testPrisma.product.deleteMany({ where: { id: fixture.productId } });
  await testPrisma.category.deleteMany({ where: { id: fixture.categoryId } });
  return false;
}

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

test("guest can track an order with its number and matching phone, and sees the live status timeline", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  let fixture: GuestOrderFixture | null = null;
  try {
    fixture = await createGuestOrder(page);
    await page.goto("/track-order", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "تتبع طلبك", exact: true })).toBeVisible();
    await page.getByLabel("رقم الطلب").fill(fixture.orderNumber);
    await page.getByLabel("رقم الهاتف المستخدم في الطلب").fill("01012345678");
    await page.getByRole("button", { name: "عرض حالة الطلب" }).click();
    await expect(page.getByRole("heading", { name: `طلب ${fixture.orderNumber}`, exact: true })).toBeVisible();
    await expect(page.getByText("تم استلام الطلب", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("•••• 5678", { exact: true })).toBeVisible();

    await page.getByLabel("رقم الهاتف المستخدم في الطلب").fill("01099999999");
    await page.getByRole("button", { name: "عرض حالة الطلب" }).click();
    await expect(page.locator('[role="alert"]').filter({ hasText: "تعذر العثور على طلب مطابق" }))
      .toContainText("تعذر العثور على طلب مطابق");
  } finally {
    await cleanupGuestOrder(fixture);
  }
});

test("administrator can search for an order, update its status, and publish a timeline note", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  let fixture: GuestOrderFixture | null = null;
  const admin = await createRoleCredentialUser("admin");
  page.on("dialog", (dialog) => dialog.accept());
  try {
    fixture = await createGuestOrder(page);
    await signIn(page, admin);
    // Wait for the login redirect to finish before starting another document navigation.
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 });
    await page.goto(`/dashboard/orders?q=${encodeURIComponent(fixture.orderNumber)}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#dashboard-content").getByRole("heading", { name: "الطلبات الإلكترونية", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: fixture.orderNumber, exact: true })).toBeVisible();
    await page.getByRole("link", { name: fixture.orderNumber, exact: true }).click();

    await expect(page.getByRole("heading", { name: `طلب ${fixture.orderNumber}`, exact: true })).toBeVisible();
    await page.getByLabel("الحالة التالية").selectOption("UNDER_REVIEW");
    await page.getByLabel("رسالة تظهر للعميل في سجل المتابعة (اختياري)").fill("تمت مراجعة الطلب، وجارٍ تأكيد التجهيز.");
    const updateResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === `/api/admin/orders/${fixture!.orderId}` && response.request().method() === "PATCH";
    });
    await page.getByRole("button", { name: "حفظ الحالة الجديدة" }).click();
    expect((await updateResponse).status()).toBe(200);
    await expect(page.getByText("قيد المراجعة", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("تمت مراجعة الطلب، وجارٍ تأكيد التجهيز.", { exact: true })).toBeVisible();

    await page.goto("/track-order", { waitUntil: "domcontentloaded" });
    await page.getByLabel("رقم الطلب").fill(fixture.orderNumber);
    await page.getByLabel("رقم الهاتف المستخدم في الطلب").fill("01012345678");
    await page.getByRole("button", { name: "عرض حالة الطلب" }).click();
    await expect(page.getByText("قيد المراجعة", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("تمت مراجعة الطلب، وجارٍ تأكيد التجهيز.", { exact: true })).toBeVisible();
  } finally {
    const ledgerFixtureRetained = await cleanupGuestOrder(fixture);
    if (!ledgerFixtureRetained) await deleteRoleCredentialUser(admin.id);
  }
});

test("customer cannot view or update administrative storefront orders", async ({ page }) => {
  const customer = await createRoleCredentialUser("customer");
  try {
    await signIn(page, customer);
    await expect(page).toHaveURL(/\/account$/, { timeout: 10_000 });
    expect((await page.request.get(new URL("/api/admin/orders", page.url()).toString())).status()).toBe(403);
    expect((await page.request.patch(new URL("/api/admin/orders/not-a-real-order", page.url()).toString(), {
      data: { status: "CANCELLED", publicNote: null },
    })).status()).toBe(403);
    await page.goto("/dashboard/orders");
    await expect(page).toHaveURL(/\/forbidden$/);
  } finally {
    await deleteRoleCredentialUser(customer.id);
  }
});
