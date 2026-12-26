import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SHOP_ENABLED } from "@/lib/shop";
import { AccountView } from "./account-view";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default function AccountPage() {
  if (!SHOP_ENABLED) notFound();
  return <AccountView />;
}
