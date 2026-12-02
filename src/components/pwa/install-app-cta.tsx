"use client";

import { useEffect, useId, useRef, useState } from "react";

type InstallChoice = {
  outcome: "accepted" | "dismissed";
  platform: string;
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

type InstallState = "checking" | "native" | "ios-help" | "manual-help" | "accepted" | "installed";

interface InstallAppCTAProps {
  className?: string;
  fullWidth?: boolean;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let currentInstallState: InstallState = "checking";
const installStateListeners = new Set<(state: InstallState) => void>();
let installEventsListening = false;

function isIOSDevice() {
  const userAgent = window.navigator.userAgent;
  const platform = window.navigator.platform;
  return /iPhone|iPad|iPod/i.test(userAgent)
    || (platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
}

function isRunningStandalone() {
  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean };
  return (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches)
    || navigatorWithStandalone.standalone === true;
}

function getInitialInstallState(): InstallState {
  if (isRunningStandalone()) return "installed";
  return isIOSDevice() ? "ios-help" : "manual-help";
}

function publishInstallState(nextState: InstallState) {
  currentInstallState = nextState;
  installStateListeners.forEach((listener) => listener(nextState));
}

function handleBeforeInstallPrompt(event: Event) {
  event.preventDefault();
  deferredInstallPrompt = event as BeforeInstallPromptEvent;
  publishInstallState("native");
}

function handleAppInstalled() {
  deferredInstallPrompt = null;
  publishInstallState("installed");
}

function subscribeToInstallState(listener: (state: InstallState) => void) {
  installStateListeners.add(listener);

  if (!installEventsListening) {
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    installEventsListening = true;
  }

  if (currentInstallState === "checking") {
    currentInstallState = getInitialInstallState();
  }
  listener(currentInstallState);

  return () => {
    installStateListeners.delete(listener);
    if (installStateListeners.size === 0 && installEventsListening) {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      installEventsListening = false;
    }
  };
}

export function InstallAppCTA({ className = "", fullWidth = false }: InstallAppCTAProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const [installState, setInstallState] = useState<InstallState>("checking");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPrompting, setIsPrompting] = useState(false);

  useEffect(() => subscribeToInstallState(setInstallState), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [isDialogOpen]);

  async function handleInstall() {
    const installEvent = deferredInstallPrompt;
    if (!installEvent) {
      setIsDialogOpen(true);
      return;
    }

    setIsPrompting(true);
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      deferredInstallPrompt = null;
      if (choice.outcome === "accepted") {
        // Acceptance is only pending; the appinstalled event confirms completion.
        if (currentInstallState !== "installed") publishInstallState("accepted");
      } else {
        publishInstallState(getInitialInstallState());
        setIsDialogOpen(true);
      }
    } catch {
      deferredInstallPrompt = null;
      publishInstallState(getInitialInstallState());
      setIsDialogOpen(true);
    } finally {
      setIsPrompting(false);
    }
  }

  if (installState === "checking") return null;

  if (installState === "accepted") {
    return (
      <span
        role="status"
        className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] bg-[#315e83]/10 px-3 py-2 text-xs font-semibold text-[#315e83] ${fullWidth ? "w-full" : ""} ${className}`}
      >
        جارٍ إكمال التثبيت…
      </span>
    );
  }

  if (installState === "installed") {
    return (
      <span
        role="status"
        className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] bg-[#2f6b4f]/10 px-3 py-2 text-xs font-semibold text-[#2f6b4f] ${fullWidth ? "w-full" : ""} ${className}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 12 4 4L19 6" />
        </svg>
        التطبيق مثبت بالفعل
      </span>
    );
  }

  const canUseNativePrompt = installState === "native" && deferredInstallPrompt !== null;
  const buttonLabel = canUseNativePrompt ? "تثبيت التطبيق" : "طريقة تثبيت التطبيق";

  return (
    <>
      <button
        type="button"
        onClick={canUseNativePrompt ? handleInstall : () => setIsDialogOpen(true)}
        disabled={isPrompting}
        className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] border border-[#b6a38f] bg-white px-3 py-2 text-xs font-semibold text-[#292724] transition hover:bg-[#f6f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 ${fullWidth ? "w-full" : ""} ${className}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4m0 0L8 8m4-4 4 4" />
          <path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" />
        </svg>
        {isPrompting ? "جارٍ فتح نافذة التثبيت…" : buttonLabel}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onCancel={() => setIsDialogOpen(false)}
        onClose={() => setIsDialogOpen(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-[#e8e1d8] bg-white p-0 text-[#292724] shadow-2xl backdrop:bg-[#292724]/45"
      >
        <div dir="rtl" className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#75695d]">نَسَق · تثبيت التطبيق</p>
              <h2 id={dialogTitleId} className="mt-2 text-lg font-bold">إضافة نَسَق إلى جهازك</h2>
            </div>
            <button
              type="button"
              onClick={() => setIsDialogOpen(false)}
              aria-label="إغلاق تعليمات التثبيت"
              className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-[#e8e1d8] text-[#75695d] hover:bg-[#f6f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          {installState === "ios-help" ? (
            <ol className="mt-4 list-decimal space-y-3 pe-5 text-sm leading-7 text-[#62594f]">
              <li>افتح نَسَق في متصفح Safari.</li>
              <li>اضغط زر المشاركة <span dir="ltr" className="font-semibold text-[#292724]">Share</span>.</li>
              <li>اختر <span dir="ltr" className="font-semibold text-[#292724]">Add to Home Screen</span> (إضافة إلى الشاشة الرئيسية).</li>
              <li>اضغط <span dir="ltr" className="font-semibold text-[#292724]">Add</span> لإضافة أيقونة نَسَق إلى الشاشة الرئيسية.</li>
            </ol>
          ) : (
            <div className="mt-4 space-y-3 text-sm leading-7 text-[#62594f]">
              <p>افتح قائمة المتصفح وابحث عن خيار مثل:</p>
              <ul className="list-disc space-y-1 pe-5">
                <li><span dir="ltr" className="font-semibold text-[#292724]">Install app</span> (تثبيت التطبيق).</li>
                <li><span dir="ltr" className="font-semibold text-[#292724]">Add to Home Screen</span> (إضافة إلى الشاشة الرئيسية).</li>
                <li><span dir="ltr" className="font-semibold text-[#292724]">Add to Dock</span> في المتصفحات التي توفره.</li>
              </ul>
              <p>قد يختلف اسم الخيار ومكانه حسب المتصفح والجهاز. إذا لم يظهر، تأكد من استخدام متصفح يدعم تثبيت تطبيقات الويب وأن الموقع يعمل عبر اتصال آمن.</p>
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setIsDialogOpen(false)}
              className="min-h-10 rounded-[10px] bg-[#292724] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#413d38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2"
            >
              فهمت
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
