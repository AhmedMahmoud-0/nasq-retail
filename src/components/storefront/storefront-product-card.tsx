import Image from "next/image";
import Link from "next/link";
import type { StorefrontProduct } from "@/modules/storefront/storefront";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { CustomerFavoriteButton } from "@/components/customers/customer-favorite-button";

export function StorefrontProductCard({ product, currencyCode }: { product: StorefrontProduct; currencyCode: string }) {
  const image = product.images[0];

  return (
    <article className="group min-w-0">
      <div className="relative">
        <Link href={`/product/${product.slug}`} className="block">
          <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-[#e8e1d8] bg-[#eee8df]">
            {image ? (
              <Image
                src={image.url}
                alt={product.name}
                fill
                sizes="(max-width: 767px) 48vw, (max-width: 1023px) 31vw, (max-width: 1279px) 23vw, 19vw"
                unoptimized
                className="object-cover transition duration-500 group-hover:scale-[1.035]"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,#eee8df,#e5ddd2)]">
                <span className="text-5xl font-bold text-[#b6a38f]" aria-hidden="true">نَ</span>
              </div>
            )}
            <span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold ${product.isAvailable ? "bg-white/95 text-[#2f6b4f]" : "bg-[#292724]/90 text-white"}`}>
              {product.isAvailable ? "متاح" : "غير متاح حاليًا"}
            </span>
          </div>
          <div className="px-0.5 pt-3">
            <p className="text-xs text-[#75695d]">{product.categoryName}</p>
            <h3 className="mt-1 line-clamp-2 min-h-11 text-sm font-semibold leading-6 text-[#292724] sm:text-base">{product.name}</h3>
            <div className="mt-2 flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-bold text-[#292724] sm:text-base">{formatStorefrontCurrency(product.price, currencyCode)}</span>
              {product.maximumPrice !== product.price ? (
                <span className="text-xs text-[#75695d]">حتى {formatStorefrontCurrency(product.maximumPrice, currencyCode)}</span>
              ) : null}
            </div>
          </div>
        </Link>
        <div className="absolute left-3 top-3"><CustomerFavoriteButton productId={product.id} /></div>
      </div>
    </article>
  );
}

export function StorefrontProductGrid({ products, currencyCode, emptyMessage = "لا توجد منتجات مطابقة حاليًا." }: {
  products: StorefrontProduct[];
  currencyCode: string;
  emptyMessage?: string;
}) {
  if (products.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#cbbcac] bg-white/70 px-5 py-12 text-center">
        <p className="text-base font-semibold text-[#292724]">لا توجد منتجات لعرضها</p>
        <p className="mt-2 text-sm leading-7 text-[#75695d]">{emptyMessage}</p>
        <Link href="/shop" className="mt-5 inline-flex h-11 items-center rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white">تصفح كل المنتجات</Link>
      </div>
    );
  }

  return (
    <div data-testid="storefront-product-grid" className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4 lg:gap-x-6 xl:grid-cols-5">
      {products.map((product) => <StorefrontProductCard key={product.id} product={product} currencyCode={currencyCode} />)}
    </div>
  );
}
