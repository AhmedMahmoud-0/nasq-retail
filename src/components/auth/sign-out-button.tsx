"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    if (isPending) return;
    setError(null);
    setIsPending(true);

    try {
      const result = await signOut();
      if (result.error) {
        setError("تعذر تسجيل الخروج. حاول مرة أخرى.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError("تعذر تسجيل الخروج. حاول مرة أخرى.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isPending}
        className="rounded-[10px] border border-[#b6a38f] px-4 py-2.5 text-sm font-semibold text-[#292724] transition hover:bg-[#e8e1d8] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "جارٍ تسجيل الخروج..." : "تسجيل الخروج"}
      </button>
      {error ? <p role="alert" className="text-sm text-[#a33a32]">{error}</p> : null}
    </div>
  );
}
