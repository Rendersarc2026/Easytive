import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { PasswordView } from "./password-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.shop.password.title, robots: { index: false }, referrer: "no-referrer" };
}

export default function PasswordPage() {
  if (!SHOP_ENABLED) notFound();
  return <PasswordView />;
}
