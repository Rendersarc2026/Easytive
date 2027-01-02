import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { OrderView } from "./order-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.shop.order.title, robots: { index: false }, referrer: "no-referrer" };
}

export default function OrderPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap" data-clarity-mask="true">
      <OrderView />
    </div>
  );
}
