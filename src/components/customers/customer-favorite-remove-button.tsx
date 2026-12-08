"use client";

import { useState } from "react";

export function CustomerFavoriteRemoveButton({ productId, onRemoved }: { productId: string; onRemoved: (productId: string) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/account/favorites/${encodeURIComponent(productId)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("تعذر إزالة المنتج من المفضلة.");
      onRemoved(productId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحديث المفضلة.");
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" disabled={pending} onClick={() => void remove()} className="text-xs font-semibold text-[#a33a32] hover:underline disabled:opacity-50">
        {pending ? "جارٍ الإزالة..." : "إزالة من المفضلة"}
      </button>
      {error ? <span role="alert" className="text-[11px] text-[#a33a32]">{error}</span> : null}
    </span>
  );
}
