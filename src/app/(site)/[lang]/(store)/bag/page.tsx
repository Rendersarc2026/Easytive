import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { BagView } from "./bag-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.shop.bag.short, robots: { index: false } };
}

export default function BagPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap">
      <BagView />
    </div>
  );
}
