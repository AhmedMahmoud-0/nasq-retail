import type { Metadata } from "next";
import { CustomerAddressManager } from "@/components/customers/customer-address-manager";
import { listCustomerAddresses } from "@/modules/customers/customer-account";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "عناوين التوصيل" };
export default async function CustomerAddressesPage() {
  const session = await requirePagePermission("profile.view.own");
  const addresses = await listCustomerAddresses(session.user.id);
  return <CustomerAddressManager initialAddresses={addresses} />;
}
