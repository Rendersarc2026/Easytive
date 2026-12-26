import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SHOP_ENABLED } from "@/lib/shop";
import { BagView } from "./bag-view";

export const metadata: Metadata = { title: "Bag", robots: { index: false } };

export default function BagPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap">
      <BagView />
    </div>
  );
}
