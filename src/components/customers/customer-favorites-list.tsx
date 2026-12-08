"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { CustomerFavoriteRemoveButton } from "./customer-favorite-remove-button";

type Favorite = {
  id: string;
  product: {
    id: string;
    name: string;
    slug: string;
    basePrice: number;
    imageUrl: string | null;
    availableQuantity: number;
    isAvailable: boolean;
    category: { name: string; slug: string };
  };
};

export function CustomerFavoritesList({ initialFavorites, currencyCode }: { initialFavorites: Favorite[]; currencyCode: string }) {
  const [favorites, setFavorites] = useState(initialFavorites);
  return favorites.length ? (
    <div className="grid gap-3 sm:grid-cols-2">
      {favorites.map((favorite) => (
        <article key={favorite.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-[#e8e1d8] bg-white p-3 sm:p-4">
          <Link href={`/product/${favorite.product.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-lg border border-[#e8e1d8] bg-[#eee8df] sm:size-28">
            {favorite.product.imageUrl ? <Image src={favorite.product.imageUrl} alt={favorite.product.name} fill sizes="112px" unoptimized className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-3xl font-bold text-[#b6a38f]">نَ</span>}
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#75695d]">{favorite.product.category.name}</p>
            <Link href={`/product/${favorite.product.slug}`} className="mt-1 block line-clamp-2 text-sm font-bold text-[#292724] hover:underline">{favorite.product.name}</Link>
            <p className="mt-2 text-sm font-semibold">{formatStorefrontCurrency(favorite.product.basePrice, currencyCode)}</p>
            <p className={`mt-1 text-xs font-medium ${favorite.product.isAvailable ? "text-[#2f6b4f]" : "text-[#a33a32]"}`}>
              {favorite.product.isAvailable ? `متاح (${favorite.product.availableQuantity.toLocaleString("ar-EG")})` : "غير متاح حاليًا"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <CustomerFavoriteRemoveButton productId={favorite.product.id} onRemoved={(productId) => setFavorites((items) => items.filter((item) => item.product.id !== productId))} />
              <Link href={`/product/${favorite.product.slug}`} className="text-xs font-semibold text-[#75695d] hover:underline">عرض التفاصيل</Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  ) : (
    <div className="rounded-2xl border border-dashed border-[#d6c9bb] bg-white p-8 text-center">
      <h2 className="font-bold">قائمة المفضلة فارغة</h2>
      <p className="mt-2 text-sm leading-7 text-[#75695d]">احفظ المنتجات التي ترغب في الرجوع إليها لاحقًا.</p>
      <Link href="/shop" className="mt-5 inline-flex h-11 items-center rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white">تصفح المنتجات</Link>
    </div>
  );
}
