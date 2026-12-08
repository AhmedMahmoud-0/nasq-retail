import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { testPrisma } from "../helpers/auth.test-config";

test("guest can confirm a COD order, see its confirmation, and reserve stock without consuming it", async ({ page }) => {
  const suffix = randomUUID();
  const categoryId = `checkout-e2e-category-${suffix}`;
  const productId = `checkout-e2e-product-${suffix}`;
  const variantId = `checkout-e2e-variant-${suffix}`;
  const productSlug = `checkout-e2e-product-${suffix}`;
  const shippingId = `checkout-e2e-shipping-${suffix}`;
  let orderId: string | null = null;
  let idempotencyKey: string | null = null;
  let balanceId: string | null = null;

  try {
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });
    await testPrisma.category.create({ data: { id: categoryId, name: "تصنيف إتمام الطلب", slug: `checkout-e2e-category-${suffix}`, isActive: true } });
    await testPrisma.product.create({ data: {
      id: productId, name: `قميص إتمام الطلب ${suffix.slice(0, 6)}`, slug: productSlug,
      categoryId, basePrice: "420.00", isActive: true, isPublished: true,
    } });
    await testPrisma.productVariant.create({ data: {
      id: variantId, productId, sku: `CHECKOUT-E2E-${suffix.slice(0, 8).toUpperCase()}`,
      combinationKey: `checkout-e2e-${suffix}`, priceOverride: "450.00", isActive: true,
    } });
    const balance = await testPrisma.inventoryBalance.create({ data: {
      warehouseId: warehouse.id, variantId, onHand: "6.000", reserved: "1.000", minimumQuantity: "0.000",
    } });
    balanceId = balance.id;
    await testPrisma.storefrontShippingOption.create({ data: {
      id: shippingId, name: "شحن القاهرة للاختبار", description: "توصيل تجريبي", fee: "40.00",
      coveredGovernorates: ["القاهرة"], isActive: true, sortOrder: -999,
    } });
    const cod = await testPrisma.storefrontPaymentOption.findUniqueOrThrow({ where: { code: "CASH_ON_DELIVERY" } });
    expect(cod.isActive).toBe(true);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate((items) => localStorage.setItem("nasq:guest-cart:v1", JSON.stringify(items)), [{ variantId, quantity: 2 }]);
    await page.goto("/checkout", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: "إتمام الطلب", exact: true })).toBeVisible();
    await page.getByLabel("الاسم الكامل").fill("عميل إتمام الطلب");
    await page.getByLabel("رقم الهاتف").fill("01012345678");
    await page.getByLabel("البريد الإلكتروني (اختياري)").fill("checkout-e2e@example.test");
    await page.getByLabel("المحافظة").fill("القاهرة");
    await page.getByLabel("المدينة أو المنطقة").fill("مدينة نصر");
    await page.getByLabel("الحي (اختياري)").fill("الحي السابع");
    await page.getByLabel("الشارع والعنوان بالتفصيل").fill("شارع الاختبار 10");
    await page.getByLabel("رقم العقار (اختياري)").fill("8");
    await page.getByRole("radio", { name: /شحن القاهرة للاختبار/ }).check();
    await expect(page.getByRole("radio", { name: /شحن القاهرة للاختبار/ })).toBeChecked();
    await expect(page.getByRole("radio", { name: /الدفع عند الاستلام/ })).toBeChecked();

    const requestPromise = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname === "/api/checkout" && request.method() === "POST";
    });
    const responsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/checkout" && response.request().method() === "POST";
    });
    await page.getByRole("button", { name: "تأكيد الطلب", exact: true }).click();
    const request = await requestPromise;
    idempotencyKey = (request.postDataJSON() as { idempotencyKey: string }).idempotencyKey;
    const response = await responsePromise;
    expect(response.ok()).toBe(true);
    const payload = await response.json() as { data: { order: { id: string; confirmationToken: string; number: string } } };
    orderId = payload.data.order.id;

    await expect(page).toHaveURL(/\/checkout\/success\?token=/);
    await expect(page.getByText("تم استلام طلبك بنجاح", { exact: true })).toBeVisible();
    await expect(page.getByText(payload.data.order.number, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("nasq:guest-cart:v1"))).toBeNull();

    const savedOrder = await testPrisma.storefrontOrder.findUniqueOrThrow({ where: { id: orderId } });
    expect(savedOrder.status).toBe("RECEIVED");
    expect(savedOrder.paymentStatus).toBe("PENDING");
    expect(savedOrder.paymentOptionCode).toBe("CASH_ON_DELIVERY");
    expect(savedOrder.subtotal.toFixed(2)).toBe("900.00");
    expect(savedOrder.shippingFee.toFixed(2)).toBe("40.00");
    expect(savedOrder.total.toFixed(2)).toBe("940.00");
    const savedBalance = await testPrisma.inventoryBalance.findUniqueOrThrow({ where: { id: balanceId } });
    expect(savedBalance.onHand.toFixed(3)).toBe("6.000");
    expect(savedBalance.reserved.toFixed(3)).toBe("3.000");
    expect(await testPrisma.storefrontStockReservation.count({ where: { orderItem: { orderId }, status: "ACTIVE" } })).toBe(1);
  } finally {
    if (!orderId && idempotencyKey) {
      const order = await testPrisma.storefrontOrder.findUnique({ where: { idempotencyKey }, select: { id: true } });
      orderId = order?.id ?? null;
    }
    if (orderId) await testPrisma.storefrontOrder.deleteMany({ where: { id: orderId } });
    await testPrisma.storefrontShippingOption.deleteMany({ where: { id: shippingId } });
    if (balanceId) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
    await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
    await testPrisma.product.deleteMany({ where: { id: productId } });
    await testPrisma.category.deleteMany({ where: { id: categoryId } });
    await page.evaluate(() => localStorage.removeItem("nasq:guest-cart:v1")).catch(() => undefined);
  }
});
