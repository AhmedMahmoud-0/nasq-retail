import type { Metadata } from "next";
import { PosWorkspace } from "@/components/pos/pos-workspace";
import { getPosCatalog } from "@/modules/pos/pos-catalog";
import { parsePosCatalogQuery } from "@/modules/pos/pos-catalog-validation";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "نقطة البيع | نَسَق",
  robots: { index: false, follow: false },
};

export default async function PosPage() {
  const session = await requirePagePermission("pos.access");
  const initialCatalog = await getPosCatalog(parsePosCatalogQuery(new URLSearchParams()));
  return <PosWorkspace initialCatalog={initialCatalog} cashierName={session.user.name} />;
}
