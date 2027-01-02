import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { AccountView } from "./account-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.shop.account.title, robots: { index: false } };
}

export default function AccountPage() {
  if (!SHOP_ENABLED) notFound();
  return <AccountView />;
}
