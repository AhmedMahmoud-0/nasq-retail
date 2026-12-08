"use client";

import Link from "next/link";
import { useStorefrontCart } from "./storefront-cart-provider";

export function StorefrontCartLink() {
  const { cart, loading } = useStorefrontCart();
  return (
    <Link href="/cart" aria-label={`سلة التسوق، ${cart.itemCount.toLocaleString("ar-EG")} صنف`} className="relative inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-xs font-semibold text-[#75695d] transition hover:border-[#b6a38f] hover:text-[#292724]">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 1.9-1.5L20 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="17" cy="20" r="1" />
      </svg>
      <span className="hidden sm:inline">السلة</span>
      <span className="grid min-w-5 place-items-center rounded-full bg-[#292724] px-1.5 py-0.5 text-[10px] font-bold text-white" aria-live="polite">
        {loading ? "…" : cart.itemCount.toLocaleString("ar-EG")}
      </span>
    </Link>
  );
}
