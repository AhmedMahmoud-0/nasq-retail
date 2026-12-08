import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { StorefrontCheckoutInput } from "./checkout-validation";

function checkoutError(message: string, code: string, statusCode = 409): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function money(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function requestFingerprint(input: StorefrontCheckoutInput, userId: string | null): string {
  const stable = JSON.stringify({
    userId,
    items: [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId)),
    addressId: input.addressId,
    customerName: input.customerName,
    phone: input.phone,
    email: input.email,
    governorate: input.governorate,
    city: input.city,
    district: input.district,
    streetAddress: input.streetAddress,
    buildingNumber: input.buildingNumber,
    floor: input.floor,
    apartment: input.apartment,
    landmark: input.landmark,
    deliveryNotes: input.deliveryNotes,
    shippingOptionId: input.shippingOptionId,
    expectedShippingFee: input.expectedShippingFee,
    paymentOptionCode: input.paymentOptionCode,
  });
  return createHash("sha256").update(stable).digest("hex");
}

async function nextStorefrontOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ value: bigint }>>(Prisma.sql`
    SELECT nextval('"StorefrontOrder_number_seq"') AS value
  `);
  const value = rows[0]?.value;
  if (value === undefined) checkoutError("تعذر إنشاء رقم الطلب. حاول مرة أخرى.", "CHECKOUT_ORDER_NUMBER_UNAVAILABLE", 500);
  return `WEB-${String(value).padStart(8, "0")}`;
}

const ORDER_CONFIRMATION_SELECT = {
  id: true,
  number: true,
  userId: true,
  confirmationToken: true,
  status: true,
  paymentStatus: true,
  customerName: true,
  phone: true,
  email: true,
  governorate: true,
  city: true,
  district: true,
  streetAddress: true,
  buildingNumber: true,
  floor: true,
  apartment: true,
  landmark: true,
  deliveryNotes: true,
  shippingOptionName: true,
  shippingFee: true,
  paymentOptionCode: true,
  paymentOptionName: true,
  currencyCode: true,
  subtotal: true,
  discountTotal: true,
  total: true,
  createdAt: true,
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, productName: true, productSlug: true, sku: true, attributes: true, quantity: true, unitPrice: true, discountAmount: true, total: true },
  },
} satisfies Prisma.StorefrontOrderSelect;

type StorefrontOrderRecord = Prisma.StorefrontOrderGetPayload<{ select: typeof ORDER_CONFIRMATION_SELECT }>;

function confirmationDto(order: StorefrontOrderRecord) {
  return {
    id: order.id,
    number: order.number,
    isAccountOrder: order.userId !== null,
    confirmationToken: order.confirmationToken,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerName: order.customerName,
    phone: order.phone,
    email: order.email,
    address: {
      governorate: order.governorate,
      city: order.city,
      district: order.district,
      streetAddress: order.streetAddress,
      buildingNumber: order.buildingNumber,
      floor: order.floor,
      apartment: order.apartment,
      landmark: order.landmark,
      deliveryNotes: order.deliveryNotes,
    },
    shipping: { name: order.shippingOptionName, fee: money(order.shippingFee) },
    payment: { code: order.paymentOptionCode, name: order.paymentOptionName, status: order.paymentStatus },
    currencyCode: order.currencyCode,
    subtotal: money(order.subtotal),
    discountTotal: money(order.discountTotal),
    total: money(order.total),
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      productSlug: item.productSlug,
      sku: item.sku,
      attributes: item.attributes,
      quantity: item.quantity,
      unitPrice: money(item.unitPrice),
      discountAmount: money(item.discountAmount),
      total: money(item.total),
    })),
  };
}

export async function getStorefrontCheckoutOptions() {
  const prisma = getPrismaClient();
  const [shippingOptions, paymentOptions, settings] = await Promise.all([
    prisma.storefrontShippingOption.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, description: true, fee: true, coveredGovernorates: true },
    }),
    prisma.storefrontPaymentOption.findMany({
      where: { isActive: true, kind: "CASH_ON_DELIVERY" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { code: true, name: true, description: true, kind: true },
    }),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { storeName: true, currencyCode: true } }),
  ]);
  return {
    storeName: settings?.storeName ?? "نَسَق",
    currencyCode: settings?.currencyCode?.trim().toUpperCase() || "EGP",
    shippingOptions: shippingOptions.map((option) => ({
      ...option,
      fee: money(option.fee),
    })),
    paymentOptions,
  };
}

export async function getStorefrontCheckoutIdentity(userId: string) {
  const prisma = getPrismaClient();
  const user = await prisma.user.findUnique({
    where: { id: userId, isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      customerProfile: { select: { phone: true } },
      customerAddresses: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        select: {
          id: true, label: true, recipientName: true, phone: true, governorate: true, city: true,
          district: true, streetAddress: true, buildingNumber: true, floor: true, apartment: true,
          landmark: true, deliveryNotes: true, isDefault: true,
        },
      },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.customerProfile?.phone ?? "",
    addresses: user.customerAddresses,
  };
}

export async function getStorefrontOrderConfirmation(token: string) {
  const prisma = getPrismaClient();
  const order = await prisma.storefrontOrder.findUnique({
    where: { confirmationToken: token },
    select: ORDER_CONFIRMATION_SELECT,
  });
  return order ? confirmationDto(order) : null;
}

async function getCheckoutCartLines(tx: Prisma.TransactionClient, input: StorefrontCheckoutInput, userId: string | null) {
  if (!userId) return input.items;
  const cart = await tx.customerCart.findUnique({
    where: { userId },
    include: { items: { select: { variantId: true, quantity: true } } },
  });
  const saved = cart?.items ?? [];
  const requested = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
  const current = [...saved].sort((a, b) => a.variantId.localeCompare(b.variantId));
  if (requested.length !== current.length || requested.some((line, index) =>
    line.variantId !== current[index]?.variantId || line.quantity !== current[index]?.quantity)) {
    checkoutError("تغيرت السلة منذ فتح صفحة الدفع. راجع السلة ثم أعد المحاولة.", "CHECKOUT_CART_CHANGED");
  }
  return requested;
}

async function loadCheckoutAddress(tx: Prisma.TransactionClient, input: StorefrontCheckoutInput, userId: string | null) {
  if (input.addressId) {
    if (!userId) checkoutError("يجب تسجيل الدخول لاستخدام عنوان محفوظ.", "CHECKOUT_ADDRESS_FORBIDDEN", 403);
    const [address, user] = await Promise.all([
      tx.customerAddress.findFirst({ where: { id: input.addressId, userId } }),
      tx.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }),
    ]);
    if (!address || !user) checkoutError("عنوان التوصيل المحدد غير موجود في حسابك.", "CHECKOUT_ADDRESS_NOT_FOUND", 404);
    return {
      customerName: address.recipientName,
      phone: address.phone,
      email: input.email || user.email || null,
      governorate: address.governorate,
      city: address.city,
      district: address.district,
      streetAddress: address.streetAddress,
      buildingNumber: address.buildingNumber,
      floor: address.floor,
      apartment: address.apartment,
      landmark: address.landmark,
      deliveryNotes: address.deliveryNotes,
    };
  }
  return {
    customerName: input.customerName,
    phone: input.phone,
    email: input.email,
    governorate: input.governorate,
    city: input.city,
    district: input.district || null,
    streetAddress: input.streetAddress,
    buildingNumber: input.buildingNumber || null,
    floor: input.floor || null,
    apartment: input.apartment || null,
    landmark: input.landmark || null,
    deliveryNotes: input.deliveryNotes || null,
  };
}

export async function placeStorefrontOrder(input: StorefrontCheckoutInput, userId: string | null) {
  const fingerprint = requestFingerprint(input, userId);
  try {
    return await getPrismaClient().$transaction(async (tx) => {
      const previous = await tx.storefrontOrder.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { requestFingerprint: true, ...ORDER_CONFIRMATION_SELECT },
      });
      if (previous) {
        if (previous.userId !== userId || previous.requestFingerprint !== fingerprint) {
          checkoutError("مفتاح محاولة إتمام الطلب مستخدم لبيانات مختلفة. أعد تحميل صفحة الدفع.", "CHECKOUT_IDEMPOTENCY_CONFLICT", 409);
        }
        return confirmationDto(previous);
      }

      const lines = await getCheckoutCartLines(tx, input, userId);
      if (!lines.length) checkoutError("سلة التسوق فارغة. أضف منتجات قبل إتمام الطلب.", "CHECKOUT_CART_EMPTY", 400);

      const address = await loadCheckoutAddress(tx, input, userId);
      const [shippingOption, paymentOption, settings, variants, accountUser] = await Promise.all([
        tx.storefrontShippingOption.findUnique({ where: { id: input.shippingOptionId } }),
        tx.storefrontPaymentOption.findUnique({ where: { code: input.paymentOptionCode } }),
        tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
        tx.productVariant.findMany({
          where: { id: { in: lines.map((line) => line.variantId) } },
          select: {
            id: true, sku: true, isActive: true, priceOverride: true,
            product: {
              select: {
                id: true, name: true, slug: true, basePrice: true, isActive: true, isPublished: true,
                category: { select: { isActive: true } },
              },
            },
            attributeValues: {
              orderBy: { attributeId: "asc" },
              select: { attributeValue: { select: { value: true, attribute: { select: { name: true, key: true } } } } },
            },
          },
        }),
        userId ? tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, isActive: true } }) : Promise.resolve(null),
      ]);

      if (!shippingOption?.isActive) checkoutError("خيار الشحن المحدد لم يعد متاحًا. اختر خيارًا آخر.", "CHECKOUT_SHIPPING_UNAVAILABLE", 409);
      const normalizedGovernorate = address.governorate.trim();
      if (shippingOption.coveredGovernorates.length && !shippingOption.coveredGovernorates.some((value) => value.trim() === normalizedGovernorate)) {
        checkoutError("خيار الشحن المحدد لا يغطي المحافظة المختارة.", "CHECKOUT_SHIPPING_GOVERNORATE_UNSUPPORTED", 409);
      }
      if (!new Prisma.Decimal(shippingOption.fee).equals(new Prisma.Decimal(input.expectedShippingFee))) {
        checkoutError("تغيرت تكلفة الشحن. راجع الإجمالي المحدث قبل تأكيد الطلب.", "CHECKOUT_SHIPPING_FEE_CHANGED", 409);
      }
      if (!paymentOption?.isActive) checkoutError("طريقة الدفع المحددة لم تعد مفعلة.", "CHECKOUT_PAYMENT_UNAVAILABLE", 409);
      if (paymentOption.kind !== "CASH_ON_DELIVERY") {
        checkoutError("طريقة الدفع الإلكترونية غير متاحة حتى يتم ربط مزود دفع معتمد.", "CHECKOUT_PAYMENT_PROVIDER_UNAVAILABLE", 409);
      }
      if (userId && (!accountUser || !accountUser.isActive)) checkoutError("حساب العميل غير نشط.", "CHECKOUT_CUSTOMER_INACTIVE", 403);

      const variantMap = new Map(variants.map((variant) => [variant.id, variant]));
      if (variantMap.size !== lines.length) checkoutError("أحد المنتجات لم يعد موجودًا. راجع السلة.", "CHECKOUT_ITEM_UNAVAILABLE", 409);

      const pricedLines = lines.map((line) => {
        const variant = variantMap.get(line.variantId);
        if (!variant || !variant.isActive || !variant.product.isActive || !variant.product.isPublished || !variant.product.category.isActive) {
          checkoutError("أحد المنتجات أو المتغيرات لم يعد متاحًا في المتجر.", "CHECKOUT_ITEM_UNAVAILABLE", 409);
        }
        const unitPrice = variant.priceOverride ?? variant.product.basePrice;
        if (!unitPrice.equals(new Prisma.Decimal(line.expectedUnitPrice))) {
          checkoutError(`تغير سعر ${variant.product.name} منذ عرض السلة. راجع السعر الجديد قبل تأكيد الطلب.`, "CHECKOUT_PRICE_CHANGED", 409);
        }
        const total = unitPrice.mul(line.quantity).toDecimalPlaces(2);
        return {
          input: line,
          variant,
          unitPrice,
          total,
          attributes: variant.attributeValues.map((link) => ({
            name: link.attributeValue.attribute.name,
            key: link.attributeValue.attribute.key,
            value: link.attributeValue.value,
          })),
        };
      });

      // Lock every active inventory balance for all order variants in a stable order.
      // This prevents two simultaneous website checkouts (or a POS sale) from reserving the same last units.
      const variantIds = pricedLines.map((line) => line.variant.id);
      const lockedBalances = await tx.$queryRaw<Array<{ id: string; variantId: string; onHand: string; reserved: string }>>(Prisma.sql`
        SELECT b."id", b."variantId", b."onHand", b."reserved"
        FROM "InventoryBalance" b
        INNER JOIN "Warehouse" w ON w."id" = b."warehouseId" AND w."isActive" = TRUE
        INNER JOIN "Branch" br ON br."id" = w."branchId" AND br."isActive" = TRUE
        WHERE b."variantId" IN (${Prisma.join(variantIds)})
        ORDER BY b."variantId" ASC, b."warehouseId" ASC, b."id" ASC
        FOR UPDATE OF b
      `);
      const balancesByVariant = new Map<string, typeof lockedBalances>();
      for (const balance of lockedBalances) {
        const current = balancesByVariant.get(balance.variantId) ?? [];
        current.push(balance);
        balancesByVariant.set(balance.variantId, current);
      }
      for (const line of pricedLines) {
        const rows = balancesByVariant.get(line.variant.id) ?? [];
        const available = rows.reduce((sum, row) =>
          sum + Math.floor(Math.max(0, new Prisma.Decimal(row.onHand).sub(row.reserved).toNumber())), 0);
        if (available < line.input.quantity) {
          checkoutError(`الكمية المتاحة من ${line.variant.product.name} تغيرت. المتاح الآن ${Math.max(0, Math.floor(available))} قطعة. راجع السلة.`, "CHECKOUT_STOCK_CHANGED", 409);
        }
      }

      const subtotal = pricedLines.reduce((sum, line) => sum.add(line.total), new Prisma.Decimal(0)).toDecimalPlaces(2);
      const discountTotal = new Prisma.Decimal(0);
      const shippingFee = new Prisma.Decimal(shippingOption.fee).toDecimalPlaces(2);
      const total = subtotal.sub(discountTotal).add(shippingFee).toDecimalPlaces(2);
      const number = await nextStorefrontOrderNumber(tx);
      const confirmationToken = randomBytes(32).toString("base64url");
      const currencyCode = settings?.currencyCode?.trim().toUpperCase() || "EGP";
      const order = await tx.storefrontOrder.create({
        data: {
          number,
          idempotencyKey: input.idempotencyKey,
          requestFingerprint: fingerprint,
          confirmationToken,
          userId,
          status: "RECEIVED",
          paymentStatus: "PENDING",
          customerName: address.customerName,
          phone: address.phone,
          email: address.email,
          governorate: address.governorate,
          city: address.city,
          district: address.district,
          streetAddress: address.streetAddress,
          buildingNumber: address.buildingNumber,
          floor: address.floor,
          apartment: address.apartment,
          landmark: address.landmark,
          deliveryNotes: address.deliveryNotes,
          shippingOptionId: shippingOption.id,
          shippingOptionName: shippingOption.name,
          shippingFee,
          paymentOptionId: paymentOption.id,
          paymentOptionCode: paymentOption.code,
          paymentOptionName: paymentOption.name,
          currencyCode,
          subtotal,
          discountTotal,
          total,
        },
        select: { id: true },
      });

      await tx.storefrontOrderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: null,
          toStatus: "RECEIVED",
          actorUserId: userId,
          actorName: accountUser?.name ?? "نَسَق — المتجر الإلكتروني",
          actorEmail: accountUser?.email ?? address.email,
          publicNote: "تم استلام طلبك بنجاح.",
        },
      });

      for (const line of pricedLines) {
        const orderItem = await tx.storefrontOrderItem.create({
          data: {
            orderId: order.id,
            variantId: line.variant.id,
            productName: line.variant.product.name,
            productSlug: line.variant.product.slug,
            sku: line.variant.sku,
            attributes: line.attributes,
            quantity: line.input.quantity,
            unitPrice: line.unitPrice,
            discountAmount: 0,
            total: line.total,
          },
          select: { id: true },
        });

        let remaining = line.input.quantity;
        for (const balance of balancesByVariant.get(line.variant.id) ?? []) {
          if (remaining <= 0) break;
          const available = Math.max(0, new Prisma.Decimal(balance.onHand).sub(balance.reserved).toNumber());
          const reserveQuantity = Math.min(remaining, Math.floor(available));
          if (reserveQuantity <= 0) continue;
          await tx.inventoryBalance.update({
            where: { id: balance.id },
            data: { reserved: { increment: new Prisma.Decimal(reserveQuantity) } },
          });
          await tx.storefrontStockReservation.create({
            data: { orderItemId: orderItem.id, inventoryBalanceId: balance.id, quantity: new Prisma.Decimal(reserveQuantity) },
          });
          remaining -= reserveQuantity;
        }
        if (remaining > 0) checkoutError("تغير المخزون أثناء تأكيد الطلب. لم يتم إنشاء الطلب؛ راجع السلة.", "CHECKOUT_STOCK_CHANGED", 409);
      }

      if (userId) {
        await tx.customerCartItem.deleteMany({ where: { cart: { userId } } });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actorName: accountUser?.name ?? address.customerName,
          actorEmail: accountUser?.email ?? address.email,
          action: "STOREFRONT_ORDER_CREATED",
          entityType: "STOREFRONT_ORDER",
          entityId: order.id,
          summary: `استلام الطلب الإلكتروني ${number} بقيمة ${total.toFixed(2)} ${currencyCode} مع حجز الكميات المطلوبة.`,
          afterData: {
            number,
            total: total.toFixed(2),
            currencyCode,
            paymentOptionCode: paymentOption.code,
            shippingOptionId: shippingOption.id,
            itemCount: pricedLines.reduce((sum, line) => sum + line.input.quantity, 0),
            customerType: userId ? "REGISTERED" : "GUEST",
          },
        },
      });

      const saved = await tx.storefrontOrder.findUniqueOrThrow({ where: { id: order.id }, select: ORDER_CONFIRMATION_SELECT });
      return confirmationDto(saved);
    }, { isolationLevel: "Serializable", timeout: 25_000, maxWait: 10_000 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      checkoutError("تغير المخزون أو السلة أثناء تأكيد الطلب. حدّث الصفحة وراجع الكميات ثم أعد المحاولة.", "CHECKOUT_CONCURRENT_UPDATE", 409);
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const existing = await getPrismaClient().storefrontOrder.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { requestFingerprint: true, ...ORDER_CONFIRMATION_SELECT },
      });
      if (existing && existing.userId === userId && existing.requestFingerprint === fingerprint) return confirmationDto(existing);
      if (existing) checkoutError("مفتاح محاولة إتمام الطلب مستخدم لبيانات مختلفة. أعد تحميل صفحة الدفع.", "CHECKOUT_IDEMPOTENCY_CONFLICT", 409);
    }
    throw error;
  }
}

export async function listStorefrontShippingOptions(includeInactive = false) {
  const prisma = getPrismaClient();
  const options = await prisma.storefrontShippingOption.findMany({
    where: includeInactive ? undefined : { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return options.map((option) => ({ ...option, fee: money(option.fee), createdAt: option.createdAt.toISOString(), updatedAt: option.updatedAt.toISOString() }));
}

export async function listStorefrontPaymentOptions() {
  const prisma = getPrismaClient();
  return prisma.storefrontPaymentOption.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

export async function createStorefrontShippingOption(input: {
  name: string; description: string | null; fee: string; coveredGovernorates: string[]; isActive: boolean;
}, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const option = await tx.storefrontShippingOption.create({ data: input });
    const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
    await tx.auditLog.create({ data: {
      actorUserId, actorName: actor?.name ?? "مستخدم النظام", actorEmail: actor?.email ?? null,
      action: "STOREFRONT_SHIPPING_OPTION_CREATED", entityType: "STOREFRONT_SHIPPING_OPTION", entityId: option.id,
      summary: `إضافة خيار الشحن ${option.name} بتكلفة ${option.fee.toFixed(2)}.`,
      afterData: { name: option.name, fee: option.fee.toFixed(2), coveredGovernorates: option.coveredGovernorates, isActive: option.isActive },
    } });
    return { ...option, fee: money(option.fee), createdAt: option.createdAt.toISOString(), updatedAt: option.updatedAt.toISOString() };
  });
}

export async function updateStorefrontShippingOption(optionId: string, input: {
  name?: string; description?: string | null; fee?: string; coveredGovernorates?: string[]; isActive?: boolean;
}, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const current = await tx.storefrontShippingOption.findUnique({ where: { id: optionId } });
    if (!current) checkoutError("خيار الشحن غير موجود.", "STOREFRONT_SHIPPING_OPTION_NOT_FOUND", 404);
    const updated = await tx.storefrontShippingOption.update({ where: { id: optionId }, data: input });
    const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
    await tx.auditLog.create({ data: {
      actorUserId, actorName: actor?.name ?? "مستخدم النظام", actorEmail: actor?.email ?? null,
      action: "STOREFRONT_SHIPPING_OPTION_UPDATED", entityType: "STOREFRONT_SHIPPING_OPTION", entityId: optionId,
      summary: `تحديث خيار الشحن ${updated.name}.`,
      beforeData: { name: current.name, fee: current.fee.toFixed(2), coveredGovernorates: current.coveredGovernorates, isActive: current.isActive },
      afterData: { name: updated.name, fee: updated.fee.toFixed(2), coveredGovernorates: updated.coveredGovernorates, isActive: updated.isActive },
    } });
    return { ...updated, fee: money(updated.fee), createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() };
  });
}

export async function deleteStorefrontShippingOption(optionId: string, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const option = await tx.storefrontShippingOption.findUnique({ where: { id: optionId } });
    if (!option) checkoutError("خيار الشحن غير موجود.", "STOREFRONT_SHIPPING_OPTION_NOT_FOUND", 404);
    const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
    const orderCount = await tx.storefrontOrder.count({ where: { shippingOptionId: optionId } });
    if (orderCount > 0) {
      const updated = await tx.storefrontShippingOption.update({ where: { id: optionId }, data: { isActive: false } });
      await tx.auditLog.create({ data: {
        actorUserId, actorName: actor?.name ?? "مستخدم النظام", actorEmail: actor?.email ?? null,
        action: "STOREFRONT_SHIPPING_OPTION_DISABLED", entityType: "STOREFRONT_SHIPPING_OPTION", entityId: optionId,
        summary: `تعطيل خيار الشحن ${option.name} لارتباطه بطلبات سابقة.`,
        beforeData: { isActive: option.isActive }, afterData: { isActive: false },
      } });
      return { deleted: false, option: { ...updated, fee: money(updated.fee) } };
    }
    await tx.storefrontShippingOption.delete({ where: { id: optionId } });
    await tx.auditLog.create({ data: {
      actorUserId, actorName: actor?.name ?? "مستخدم النظام", actorEmail: actor?.email ?? null,
      action: "STOREFRONT_SHIPPING_OPTION_DELETED", entityType: "STOREFRONT_SHIPPING_OPTION", entityId: optionId,
      summary: `حذف خيار الشحن ${option.name}.`, beforeData: { name: option.name, fee: option.fee.toFixed(2) },
    } });
    return { deleted: true };
  });
}

export async function setStorefrontPaymentOptionActive(code: string, isActive: boolean, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const current = await tx.storefrontPaymentOption.findUnique({ where: { code } });
    if (!current) checkoutError("طريقة الدفع غير موجودة.", "STOREFRONT_PAYMENT_OPTION_NOT_FOUND", 404);
    if (current.kind !== "CASH_ON_DELIVERY") {
      checkoutError("لا يمكن تفعيل طريقة دفع إلكترونية قبل ربط مزود دفع معتمد.", "STOREFRONT_PAYMENT_PROVIDER_REQUIRED", 409);
    }
    const updated = await tx.storefrontPaymentOption.update({ where: { code }, data: { isActive } });
    const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });
    await tx.auditLog.create({ data: {
      actorUserId, actorName: actor?.name ?? "مستخدم النظام", actorEmail: actor?.email ?? null,
      action: "STOREFRONT_PAYMENT_OPTION_UPDATED", entityType: "STOREFRONT_PAYMENT_OPTION", entityId: current.id,
      summary: `${isActive ? "تفعيل" : "تعطيل"} طريقة الدفع ${current.name}.`,
      beforeData: { isActive: current.isActive }, afterData: { isActive: updated.isActive },
    } });
    return updated;
  });
}

export function createCheckoutIdempotencyKey() {
  return randomUUID();
}
