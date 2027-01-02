import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/sections/Footer";
import { ShopText } from "@/components/shop/ShopText";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import "./shop.css";

// Every store page. While the store is off these addresses don't exist (src/lib/shop.ts).
export default async function StoreLayout({ children }: { children: ReactNode }) {
  if (!SHOP_ENABLED) notFound();
  const { lang, t } = await currentDict();
  return (
    <ShopText lang={lang} t={t.shop}>
      <Header />
      <main className="shop">{children}</main>
      <Footer />
    </ShopText>
  );
}
