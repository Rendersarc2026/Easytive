import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SHOP_ENABLED } from "@/lib/shop";
import { CheckoutView } from "./checkout-view";

export const metadata: Metadata = { title: "Checkout", robots: { index: false }, referrer: "strict-origin-when-cross-origin" };

export default function CheckoutPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap" data-clarity-mask="true">
      <CheckoutView />
    </div>
  );
}
