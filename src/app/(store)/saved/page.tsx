import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProducts } from "@/data/shop";
import { SHOP_ENABLED } from "@/lib/shop";
import { SavedList } from "./saved-list";

export const metadata: Metadata = { title: "Saved", robots: { index: false } };

export default async function SavedPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap">
      <div className="shop-head">
        <h1>Saved</h1>
      </div>
      <SavedList products={await getProducts()} />
    </div>
  );
}
