import "dotenv/config";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { testAuth, testPrisma } from "../helpers/auth.test-config";
import {
  addCustomerFavorite,
  createCustomerAddress,
  deleteCustomerAddress,
  getCustomerAccount,
  isCustomerFavorite,
  listCustomerFavorites,
  removeCustomerFavorite,
  updateCustomerAddress,
  updateCustomerProfile,
} from "../../src/modules/customers/customer-account";
import { createAuthOptions } from "../../src/server/auth/auth-options";

const customerSignupAuth = betterAuth(createAuthOptions(testPrisma, false, true, true));
const createdUserIds = new Set<string>();
const createdProductIds = new Set<string>();
const createdVariantIds = new Set<string>();
const createdCategoryIds = new Set<string>();
const createdBalanceIds = new Set<string>();
const validAddress = {
  label: "المنزل", recipientName: "عميل اختبار", phone: "01012345678", governorate: "القاهرة",
  city: "مدينة نصر", district: "الحي السابع", streetAddress: "شارع الاختبار 10", buildingNumber: "8",
  floor: "3", apartment: "7", landmark: "بجوار المتجر", deliveryNotes: "اتصل قبل الوصول", isDefault: false,
};

function uniqueEmail() { return `nasq-customer-${randomUUID()}@example.test`; }

async function createUser() {
  const result = await testAuth.api.signUpEmail({ body: { name: "عميل اختبار", email: uniqueEmail(), password: "Nasq-Customer-Password-2026!" } });
  createdUserIds.add(result.user.id);
  return result.user.id;
}

describe("customer account and addresses", () => {
  afterEach(async () => {
    for (const userId of createdUserIds) await testPrisma.user.deleteMany({ where: { id: userId } });
    for (const balanceId of createdBalanceIds) await testPrisma.inventoryBalance.deleteMany({ where: { id: balanceId } });
    for (const variantId of createdVariantIds) await testPrisma.productVariant.deleteMany({ where: { id: variantId } });
    for (const productId of createdProductIds) await testPrisma.product.deleteMany({ where: { id: productId } });
    for (const categoryId of createdCategoryIds) await testPrisma.category.deleteMany({ where: { id: categoryId } });
    createdUserIds.clear();
    createdBalanceIds.clear();
    createdVariantIds.clear();
    createdProductIds.clear();
    createdCategoryIds.clear();
  });

  afterAll(async () => { await testPrisma.$disconnect(); });

  it("assigns the customer role to public email sign-ups", async () => {
    const result = await customerSignupAuth.api.signUpEmail({
      body: { name: "عميل تسجيل عام", email: uniqueEmail(), password: "Nasq-Customer-Password-2026!" },
    });
    createdUserIds.add(result.user.id);
    const roles = await testPrisma.userRole.findMany({ where: { userId: result.user.id }, select: { role: { select: { key: true } } } });
    expect(roles.map((assignment) => assignment.role.key)).toEqual(["customer"]);
  });

  it("keeps one default address and prevents cross-account address edits", async () => {
    const userId = await createUser();
    const otherUserId = await createUser();
    const first = await createCustomerAddress(userId, validAddress);
    const second = await createCustomerAddress(userId, { ...validAddress, label: "العمل", isDefault: false });

    expect(first.isDefault).toBe(true);
    expect(second.isDefault).toBe(false);
    await expect(updateCustomerAddress(otherUserId, first.id, { ...validAddress, label: "تغيير غير مصرح" })).rejects.toMatchObject({ code: "CUSTOMER_ADDRESS_NOT_FOUND" });

    const updated = await updateCustomerAddress(userId, second.id, { ...validAddress, label: "العمل", isDefault: true });
    expect(updated.isDefault).toBe(true);
    const firstAfterSwitch = await testPrisma.customerAddress.findUniqueOrThrow({ where: { id: first.id } });
    expect(firstAfterSwitch.isDefault).toBe(false);

    await deleteCustomerAddress(userId, second.id);
    const firstAfterDelete = await testPrisma.customerAddress.findUniqueOrThrow({ where: { id: first.id } });
    expect(firstAfterDelete.isDefault).toBe(true);
  });


  it("updates customer-owned profile data without changing email identity", async () => {
    const userId = await createUser();
    const updated = await updateCustomerProfile(userId, { name: "اسم العميل المعدل", phone: "+201012345678" });
    expect(updated).toMatchObject({ name: "اسم العميل المعدل", phone: "+201012345678" });
    const account = await getCustomerAccount(userId);
    expect(account).toMatchObject({ name: "اسم العميل المعدل", phone: "+201012345678", addressCount: 0, favoriteCount: 0 });
  });

  it("keeps favorites private to each customer and reports live available stock", async () => {
    const userId = await createUser();
    const otherUserId = await createUser();
    const suffix = randomUUID();
    const categoryId = `customer-integration-category-${suffix}`;
    const productId = `customer-integration-product-${suffix}`;
    const variantId = `customer-integration-variant-${suffix}`;
    createdCategoryIds.add(categoryId);
    createdProductIds.add(productId);
    createdVariantIds.add(variantId);

    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });
    await testPrisma.category.create({ data: { id: categoryId, name: "تصنيف مفضلة", slug: `customer-integration-category-${suffix}`, isActive: true } });
    await testPrisma.product.create({ data: { id: productId, name: "منتج مفضل", slug: `customer-integration-product-${suffix}`, categoryId, basePrice: "300.00", isActive: true, isPublished: true } });
    await testPrisma.productVariant.create({ data: { id: variantId, productId, sku: `CUSTOMER-INT-${suffix.slice(0, 8).toUpperCase()}`, combinationKey: `customer-int-${suffix}`, isActive: true } });
    const balance = await testPrisma.inventoryBalance.create({ data: { warehouseId: warehouse.id, variantId, onHand: "7.000", reserved: "2.000", minimumQuantity: "0.000" } });
    createdBalanceIds.add(balance.id);

    await addCustomerFavorite(userId, productId);
    await addCustomerFavorite(userId, productId);
    expect(await isCustomerFavorite(userId, productId)).toBe(true);
    expect(await isCustomerFavorite(otherUserId, productId)).toBe(false);
    expect(await testPrisma.customerFavorite.count({ where: { userId, productId } })).toBe(1);
    expect((await getCustomerAccount(userId)).favoriteCount).toBe(1);

    const favorites = await listCustomerFavorites(userId);
    expect(favorites).toHaveLength(1);
    expect(favorites[0].product).toMatchObject({ availableQuantity: 5, isAvailable: true });

    await removeCustomerFavorite(otherUserId, productId);
    expect(await isCustomerFavorite(userId, productId)).toBe(true);
    await removeCustomerFavorite(userId, productId);
    expect(await isCustomerFavorite(userId, productId)).toBe(false);
    expect((await getCustomerAccount(userId)).favoriteCount).toBe(0);
  });

});
