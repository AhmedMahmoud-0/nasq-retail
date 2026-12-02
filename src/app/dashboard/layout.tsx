import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { getDashboardNavigation } from "@/modules/users/navigation";
import { ROLE_LABELS, type RoleKey } from "@/modules/users/permissions";
import { requirePageSession } from "@/server/auth/session";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await requirePageSession();
  const access = await getUserAccessProfile(session.user.id);

  if (!access) redirect("/login");

  // Reject customer accounts at the dashboard layout boundary before the
  // dashboard shell or a protected child page starts streaming to the browser.
  // Individual pages and APIs keep their own permission checks as defense in depth.
  if (!access.permissions.has("dashboard.view")) redirect("/forbidden");

  const roleName = access.roleKeys
    .map((key) => ROLE_LABELS[key as RoleKey] ?? "مستخدم النظام")
    .join("، ");

  return (
    <DashboardShell
      user={{
        name: session.user.name,
        roleName: roleName || "مستخدم النظام",
      }}
      navigation={getDashboardNavigation(access.permissions)}
    >
      {children}
    </DashboardShell>
  );
}
