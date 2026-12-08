import type { Metadata } from "next";
import { CustomerPasswordForm } from "@/components/customers/customer-password-form";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "إعدادات الحساب" };
export default async function CustomerAccountSettingsPage() {
  await requirePagePermission("profile.view.own");
  return <CustomerPasswordForm />;
}
