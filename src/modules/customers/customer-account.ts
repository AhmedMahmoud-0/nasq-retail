import "server-only";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { CustomerAddressInput, CustomerProfileInput } from "./customer-validation";

function notFound(message: string, code: string): never {
  throw new AppError(message, { code, statusCode: 404, exposeMessage: true });
}

export async function getCustomerAccount(userId: string) {
  const prisma = getPrismaClient();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      customerProfile: { select: { phone: true } },
      _count: {
        select: {
          customerAddresses: true,
          customerFavorites: { where: { product: { isActive: true, isPublished: true } } },
          storefrontOrders: true,
        },
      },
    },
  });
  if (!user) notFound("حساب العميل غير موجود.", "CUSTOMER_NOT_FOUND");
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
    phone: user.customerProfile?.phone ?? "",
    addressCount: user._count.customerAddresses,
    favoriteCount: user._count.customerFavorites,
    orderCount: user._count.storefrontOrders,
  };
}

export async function updateCustomerProfile(userId: string, input: CustomerProfileInput) {
  const prisma = getPrismaClient();
  const [user, profile] = await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { name: input.name }, select: { id: true, name: true, email: true } }),
    prisma.customerProfile.upsert({
      where: { userId },
      create: { userId, phone: input.phone },
      update: { phone: input.phone },
      select: { phone: true },
    }),
  ]);
  return { ...user, phone: profile.phone ?? "" };
}

export async function listCustomerAddresses(userId: string) {
  const prisma = getPrismaClient();
  const rows = await prisma.customerAddress.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() }));
}

export async function createCustomerAddress(userId: string, input: CustomerAddressInput) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const count = await tx.customerAddress.count({ where: { userId } });
    const isDefault = input.isDefault || count === 0;
    if (isDefault) await tx.customerAddress.updateMany({ where: { userId }, data: { isDefault: false } });
    const address = await tx.customerAddress.create({ data: { ...input, userId, isDefault } });
    return { ...address, createdAt: address.createdAt.toISOString(), updatedAt: address.updatedAt.toISOString() };
  }, { isolationLevel: "Serializable" });
}

export async function updateCustomerAddress(userId: string, addressId: string, input: CustomerAddressInput) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.customerAddress.findFirst({ where: { id: addressId, userId }, select: { id: true, isDefault: true } });
    if (!existing) notFound("العنوان غير موجود.", "CUSTOMER_ADDRESS_NOT_FOUND");
    if (input.isDefault) await tx.customerAddress.updateMany({ where: { userId }, data: { isDefault: false } });
    const address = await tx.customerAddress.update({
      where: { id: addressId },
      data: { ...input, isDefault: input.isDefault || existing.isDefault },
    });
    return { ...address, createdAt: address.createdAt.toISOString(), updatedAt: address.updatedAt.toISOString() };
  }, { isolationLevel: "Serializable" });
}

export async function deleteCustomerAddress(userId: string, addressId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.customerAddress.findFirst({ where: { id: addressId, userId } });
    if (!existing) notFound("العنوان غير موجود.", "CUSTOMER_ADDRESS_NOT_FOUND");
    await tx.customerAddress.delete({ where: { id: addressId } });
    if (existing.isDefault) {
      const nextDefault = await tx.customerAddress.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true } });
      if (nextDefault) await tx.customerAddress.update({ where: { id: nextDefault.id }, data: { isDefault: true } });
    }
    return { deleted: true };
  }, { isolationLevel: "Serializable" });
}

export async function listCustomerFavorites(userId: string) {
  const prisma = getPrismaClient();
  const favorites = await prisma.customerFavorite.findMany({
    where: { userId, product: { isActive: true, isPublished: true } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          basePrice: true,
          category: { select: { name: true, slug: true } },
          images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 1, select: { id: true } },
          variants: {
            where: { isActive: true },
            select: {
              inventoryBalances: {
                where: { warehouse: { isActive: true, branch: { isActive: true } } },
                select: { onHand: true, reserved: true },
              },
            },
          },
        },
      },
    },
  });
  return favorites.map((favorite) => {
    const availableQuantity = favorite.product.variants.reduce((total, variant) =>
      total + variant.inventoryBalances.reduce((variantTotal, balance) =>
        variantTotal + Math.max(0, balance.onHand.toNumber() - balance.reserved.toNumber()), 0), 0);
    const image = favorite.product.images[0];
    return {
      id: favorite.id,
      createdAt: favorite.createdAt.toISOString(),
      product: {
        id: favorite.product.id,
        name: favorite.product.name,
        slug: favorite.product.slug,
        basePrice: Number(favorite.product.basePrice),
        category: favorite.product.category,
        imageUrl: image ? `/api/catalog/products/${favorite.product.id}/images/${image.id}` : null,
        availableQuantity,
        isAvailable: availableQuantity > 0,
      },
    };
  });
}

export async function addCustomerFavorite(userId: string, productId: string) {
  const prisma = getPrismaClient();
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, isPublished: true },
    select: { id: true },
  });
  if (!product) notFound("المنتج غير متاح في المتجر.", "STORE_PRODUCT_NOT_FOUND");
  await prisma.customerFavorite.createMany({ data: [{ userId, productId }], skipDuplicates: true });
  return { productId, saved: true };
}

export async function removeCustomerFavorite(userId: string, productId: string) {
  const prisma = getPrismaClient();
  await prisma.customerFavorite.deleteMany({ where: { userId, productId } });
  return { productId, saved: false };
}

export async function isCustomerFavorite(userId: string, productId: string) {
  const prisma = getPrismaClient();
  return Boolean(await prisma.customerFavorite.findUnique({ where: { userId_productId: { userId, productId } }, select: { id: true } }));
}
