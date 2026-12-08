"use client";

import { useEffect, useState } from "react";
import { addGuestFavoriteId, readGuestFavoriteIds, removeGuestFavoriteId } from "@/lib/guest-favorites";
import { useCanManageCustomerFavorites } from "./customer-favorite-access";

type AuthState = "checking" | "guest" | "customer" | "unavailable";

export function CustomerFavoriteButton({ productId }: { productId: string }) {
  const canManageFavorites = useCanManageCustomerFavorites();
  const [saved, setSaved] = useState(false);
  const [authState, setAuthState] = useState<AuthState>(canManageFavorites ? "checking" : "guest");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!canManageFavorites) {
      Promise.resolve().then(() => setSaved(readGuestFavoriteIds().includes(productId)));
      return;
    }
    const controller = new AbortController();
    fetch(`/api/account/favorites/${encodeURIComponent(productId)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          setAuthState("guest");
          setSaved(readGuestFavoriteIds().includes(productId));
          return;
        }
        if (!response.ok) {
          setAuthState("unavailable");
          return;
        }
        const result = await response.json();
        setAuthState("customer");
        setSaved(Boolean(result.data?.saved));
      })
      .catch(() => {
        if (!controller.signal.aborted) setAuthState("unavailable");
      });
    return () => controller.abort();
  }, [canManageFavorites, productId]);

  async function toggle() {
    if (pending || authState === "checking" || authState === "unavailable") return;
    setPending(true);
    setFeedback(null);
    try {
      if (authState === "guest") {
        if (saved) {
          removeGuestFavoriteId(productId);
          setSaved(false);
          setFeedback("تمت الإزالة من المفضلة على هذا الجهاز.");
        } else {
          addGuestFavoriteId(productId);
          setSaved(true);
          setFeedback("تم الحفظ على هذا الجهاز. سجّل الدخول لمزامنة المفضلة مع حسابك.");
        }
        return;
      }

      const response = saved
        ? await fetch(`/api/account/favorites/${encodeURIComponent(productId)}`, { method: "DELETE" })
        : await fetch("/api/account/favorites", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId }),
          });
      if (response.status === 401) {
        setAuthState("guest");
        if (saved) removeGuestFavoriteId(productId);
        else addGuestFavoriteId(productId);
        setSaved(!saved);
        setFeedback("تم حفظ التغيير على هذا الجهاز. سجّل الدخول لمزامنة المفضلة.");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "تعذر تحديث المفضلة.");
      setSaved(!saved);
      setFeedback(saved ? "تمت الإزالة من المفضلة." : "تمت الإضافة إلى المفضلة.");
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : "تعذر تحديث المفضلة.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={pending || authState === "checking" || authState === "unavailable"}
        aria-label={saved ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
        aria-pressed={saved}
        title={feedback ?? (saved ? "إزالة من المفضلة" : "إضافة إلى المفضلة")}
        className={`grid size-9 place-items-center rounded-full border border-[#e8e1d8] bg-white/95 text-[#75695d] transition hover:text-[#292724] disabled:opacity-60 ${saved ? "text-[#9a4b46]" : ""}`}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.8 8.6c0 5.1-8.8 10.1-8.8 10.1S3.2 13.7 3.2 8.6A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.8 2.2Z" /></svg>
      </button>
      {feedback ? <span className="sr-only" role="status">{feedback}</span> : null}
    </div>
  );
}
