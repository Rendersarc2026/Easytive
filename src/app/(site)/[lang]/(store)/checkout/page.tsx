import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { CheckoutView } from "./checkout-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.shop.checkout.title, robots: { index: false }, referrer: "strict-origin-when-cross-origin" };
}

export default function CheckoutPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap" data-clarity-mask="true">
      <CheckoutView />
    </div>
  );
}
