import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SHOP_ENABLED } from "@/lib/shop";
import { OrderView } from "./order-view";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };

export default function OrderPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap" data-clarity-mask="true">
      <OrderView />
    </div>
  );
}
