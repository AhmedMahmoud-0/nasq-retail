import type { Metadata } from "next";
import { CustomerProfileForm } from "@/components/customers/customer-profile-form";
import { getCustomerAccount } from "@/modules/customers/customer-account";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "بياناتي الشخصية" };
export default async function CustomerProfilePage() {
  const session = await requirePagePermission("profile.view.own");
  const account = await getCustomerAccount(session.user.id);
  return <CustomerProfileForm initialName={account.name} email={account.email} initialPhone={account.phone} />;
}
