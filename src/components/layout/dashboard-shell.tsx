"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { InstallAppCTA } from "@/components/pwa/install-app-cta";
import type { DashboardNavigationIcon, DashboardNavigationItem } from "@/modules/users/navigation";

interface DashboardShellProps {
  children: ReactNode;
  user: {
    name: string;
    roleName: string;
  };
  navigation: DashboardNavigationItem[];
}

function NavigationIcon({ name }: { name: DashboardNavigationIcon }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "size-5 shrink-0",
    "aria-hidden": true as const,
  };

  if (name === "pos") {
    return (
      <svg {...common}>
        <path d="M4 5v14M7 5v14M10 5v14M14 5v14M17 5v14M20 5v14" />
        <path d="M2.5 8h2M19.5 16h2" />
      </svg>
    );
  }

  if (name === "products") {
    return (
      <svg {...common}>
        <path d="m4 7 8-4 8 4-8 4z" />
        <path d="M4 7v10l8 4 8-4V7M12 11v10" />
        <path d="m8 5 8 4" />
      </svg>
    );
  }

  if (name === "categories") {
    return (
      <svg {...common}>
        <path d="M3.5 7.5h6l2 2h9v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
        <path d="M3.5 7.5v-2a2 2 0 0 1 2-2h4l2 2h6" />
      </svg>
    );
  }

  if (name === "users") {
    return (
      <svg {...common}>
        <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
        <circle cx="10" cy="7.5" r="3.5" />
        <path d="M17 4.5a3.5 3.5 0 0 1 0 6.8M19 15.5a3.5 3.5 0 0 1 2 3.2V20" />
      </svg>
    );
  }

  if (name === "roles") {
    return (
      <svg {...common}>
        <path d="M12 3 20 6v5c0 4.7-3.2 8.5-8 10-4.8-1.5-8-5.3-8-10V6z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }

  if (name === "settings") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1 1.1 1.9-1.8 1.8-1.9-1.1a7.8 7.8 0 0 1-1.9.8l-.5 2.1h-2.6l-.5-2.1a7.8 7.8 0 0 1-1.9-.8l-1.9 1.1-1.8-1.8 1.1-1.9a7.8 7.8 0 0 1-.8-1.9L4 12.6V10l2.1-.5a7.8 7.8 0 0 1 .8-1.9L5.8 5.7l1.8-1.8 1.9 1.1a7.8 7.8 0 0 1 1.9-.8L11.9 2h2.6l.5 2.1a7.8 7.8 0 0 1 1.9.8l1.9-1.1 1.8 1.8-1.1 1.9a7.8 7.8 0 0 1 .8 1.9l2.1.5v2.6l-2.1.5a7.8 7.8 0 0 1-.9 2z" transform="translate(-1 -1) scale(1.08)" />
      </svg>
    );
  }

  if (name === "inventory") {
    return (
      <svg {...common}>
        <path d="M4 5.5h16v14H4z" />
        <path d="M4 10h16M9 5.5v14M15 5.5v14" />
        <path d="M7 8h.01M12 8h.01M18 8h.01" />
      </svg>
    );
  }

  if (name === "suppliers") {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h2a4.5 4.5 0 0 1 4.5 4.5V20" />
        <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14.5a4.5 4.5 0 0 1 3.5 4.4V20" />
      </svg>
    );
  }

  if (name === "purchasing") {
    return (
      <svg {...common}>
        <path d="M4 4h2l2.1 11.2a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 1.9-1.4L21 9H7" />
        <circle cx="10" cy="20" r="1" />
        <circle cx="18" cy="20" r="1" />
        <path d="M10 12h7M13.5 8.5v7" />
      </svg>
    );
  }

  if (name === "finance") {
    return (
      <svg {...common}>
        <path d="M3 9h18M5 9v10m4-10v10m6-10v10m4-10v10M3 21h18M12 3 3 7h18z" />
      </svg>
    );
  }

  if (name === "orders") {
    return (
      <svg {...common}>
        <path d="M7 4h10l2 2v14H5V4z" />
        <path d="M9 9h6M9 13h6M9 17h3" />
        <path d="m15 4 0 3 3 0" />
      </svg>
    );
  }

  if (name === "audit") {
    return (
      <svg {...common}>
        <path d="M8 4h8l3 3v13H5V4z" />
        <path d="M8 9h8M8 13h8M8 17h5" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return open ? (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  if (href === "/dashboard/pos") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavigationLinks({
  items,
  pathname,
  onNavigate,
}: {
  items: DashboardNavigationItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-1.5">
      {items.map((item) => {
        const active = isActivePath(pathname, item.href);
        return (
          <li key={item.href}>
            <a
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`group flex min-h-11 items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2 ${
                active
                  ? "bg-[#292724] text-white shadow-sm"
                  : "text-[#62594f] hover:bg-[#f6f3ee] hover:text-[#292724]"
              }`}
            >
              <NavigationIcon name={item.icon} />
              <span>{item.label}</span>
              {active ? <span aria-hidden="true" className="ms-auto size-1.5 rounded-full bg-[#b6a38f]" /> : null}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function DashboardShell({ children, user, navigation }: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const activeItem = navigation.find((item) => isActivePath(pathname, item.href));
  const pageTitle = activeItem?.label ?? "مساحة الإدارة";
  const userInitial = user.name.trim().slice(0, 1) || "ن";

  return (
    <div className="min-h-screen bg-[#f6f3ee] text-[#292724] lg:flex">
      <a
        href="#dashboard-content"
        className="sr-only fixed right-4 top-4 z-[60] rounded-[10px] bg-white px-4 py-3 text-sm font-semibold text-[#292724] shadow-lg focus:not-sr-only"
      >
        تخطي إلى المحتوى
      </a>

      <aside className="hidden w-[272px] shrink-0 flex-col border-l border-[#e8e1d8] bg-white lg:flex">
        <div className="border-b border-[#e8e1d8] px-6 py-6">
          <Link href="/dashboard" className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]">
            <Image src="/brand-mark.svg" alt="شعار نَسَق" width={44} height={44} priority />
            <span className="min-w-0">
              <span className="block text-xl font-bold tracking-tight">نَسَق</span>
              <span className="mt-0.5 block text-[11px] text-[#75695d]">نظام إدارة متجر الملابس</span>
            </span>
          </Link>
        </div>

        <div className="flex-1 px-4 py-6">
          <p className="mb-3 px-3 text-[11px] font-semibold tracking-wide text-[#9a8c7e]">القائمة الرئيسية</p>
          <nav aria-label="التنقل الرئيسي">
            <NavigationLinks items={navigation} pathname={pathname} />
          </nav>
        </div>

        <div className="border-t border-[#e8e1d8] p-4">
          <div className="flex items-center gap-3 rounded-xl bg-[#f6f3ee] p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8e1d8] text-sm font-bold text-[#62594f]" aria-hidden="true">
              {userInitial}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="mt-0.5 block truncate text-xs text-[#75695d]">{user.roleName}</span>
            </span>
          </div>
          <p className="mt-3 px-2 text-[10px] text-[#9a8c7e]">نَسَق · مساحة إدارية محمية</p>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#e8e1d8] bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
          <div className="mx-auto flex min-h-[76px] w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavigationOpen((open) => !open)}
                aria-label={mobileNavigationOpen ? "إغلاق قائمة التنقل" : "فتح قائمة التنقل"}
                aria-expanded={mobileNavigationOpen}
                aria-controls="mobile-dashboard-navigation"
                className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-[#e8e1d8] text-[#292724] transition hover:bg-[#f6f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] lg:hidden"
              >
                <MenuIcon open={mobileNavigationOpen} />
              </button>

              <Link href="/dashboard" className="flex shrink-0 items-center gap-2 lg:hidden">
                <Image src="/brand-mark.svg" alt="" width={36} height={36} />
                <span className="text-lg font-bold">نَسَق</span>
              </Link>

              <div className="hidden min-w-0 lg:block">
                <p className="text-[11px] text-[#9a8c7e]">الإدارة / {pageTitle}</p>
                <h1 className="mt-1 truncate text-lg font-bold text-[#292724]">{pageTitle}</h1>
              </div>
              <p className="truncate text-sm font-semibold text-[#292724] sm:text-base lg:hidden">{pageTitle}</p>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <InstallAppCTA className="hidden lg:inline-flex" />
              <div className="hidden min-w-0 text-left sm:block" dir="rtl">
                <p className="max-w-44 truncate text-xs font-semibold text-[#292724]">{user.name}</p>
                <p className="mt-0.5 max-w-44 truncate text-[11px] text-[#75695d]">{user.roleName}</p>
              </div>
              <SignOutButton />
            </div>
          </div>

          {mobileNavigationOpen ? (
            <div id="mobile-dashboard-navigation" className="border-t border-[#e8e1d8] bg-white px-4 py-4 lg:hidden">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="mt-0.5 truncate text-xs text-[#75695d]">{user.roleName}</p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#e8e1d8] text-sm font-bold text-[#62594f]" aria-hidden="true">
                  {userInitial}
                </span>
              </div>
              <nav aria-label="التنقل الرئيسي على الهاتف">
                <NavigationLinks
                  items={navigation}
                  pathname={pathname}
                  onNavigate={() => setMobileNavigationOpen(false)}
                />
              </nav>
              <div className="mt-4 border-t border-[#e8e1d8] pt-4">
                <InstallAppCTA fullWidth />
              </div>
            </div>
          ) : null}
        </header>

        <main id="dashboard-content" className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-9">
          {children}
        </main>

        <footer className="border-t border-[#e8e1d8] bg-white/70 px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-1 text-[11px] text-[#8a7d70] sm:flex-row sm:items-center sm:justify-between">
            <span>نَسَق · نظام إدارة متجر الملابس</span>
            <span>مساحة العمل الإدارية</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
