import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoader } from "@/components/PageLoader";
import { getProducts } from "@/data/shop";
import { SHOP_ENABLED } from "@/lib/shop";
import { SavedList } from "./saved-list";

export const metadata: Metadata = { title: "Saved", robots: { index: false } };

export default function SavedPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap">
      <div className="shop-head">
        <h1>Saved</h1>
      </div>
      <Suspense fallback={<PageLoader />}>
        <Saved />
      </Suspense>
    </div>
  );
}

async function Saved() {
  return <SavedList products={await getProducts()} />;
}
