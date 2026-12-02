"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { signIn } from "@/lib/auth-client";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function useIsHydrated() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const isHydrated = useIsHydrated();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    setError(null);
    setIsPending(true);

    try {
      const result = await signIn.email({
        email: email.trim().toLowerCase(),
        password,
        rememberMe: true,
      });

      if (result.error) {
        setError("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
        return;
      }

      // Force a fresh server request after Better Auth has set the session cookie.
      window.location.assign("/dashboard");
    } catch {
      setError("تعذر تسجيل الدخول حاليًا. حاول مرة أخرى.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form method="post" action="/login" className="space-y-5" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <label htmlFor="email" className="block text-sm font-medium text-[#292724]">
          البريد الإلكتروني
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-full rounded-[10px] border border-[#e8e1d8] bg-white px-4 py-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30"
          placeholder="name@example.com"
          dir="ltr"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="password" className="block text-sm font-medium text-[#292724]">
          كلمة المرور
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-[10px] border border-[#e8e1d8] bg-white px-4 py-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30"
          placeholder="أدخل كلمة المرور"
        />
      </div>

      {error ? (
        <p role="alert" aria-live="polite" className="rounded-[10px] bg-[#a33a32]/10 px-3 py-2 text-sm leading-6 text-[#a33a32]">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={!isHydrated || isPending}
        className="w-full rounded-[10px] bg-[#292724] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#413d38] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
      </button>

      <p className="text-center text-xs leading-6 text-[#75695d]">
        إنشاء الحسابات وإدارتها متاح للمستخدمين المصرح لهم فقط.
      </p>
    </form>
  );
}
