import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoader } from "@/components/PageLoader";
import { getProducts } from "@/data/shop";
import { SHOP_ENABLED } from "@/lib/shop";
import { siteOpenGraph } from "@/lib/site";
import { Range } from "./range";

// Category, search and sort live in the address (/shop?category=night&sort=price-low),
// so a filtered list can be shared. range.tsx changes it as the visitor types or picks.

export const metadata: Metadata = {
  title: "Shop",
  description: "Easytive supplements for everyday urinary wellness.",
  alternates: { canonical: "/shop" },
  openGraph: { ...siteOpenGraph, url: "/shop" },
};

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  // Here as well as in the layout: Next renders both at build time, and with the
  // store off there may be no API to ask.
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap">
      <div className="shop-head">
        <h1>Shop</h1>
        <p>Supplements for everyday urinary wellness.</p>
      </div>
      <Suspense fallback={<PageLoader />}>
        <Products searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/shop">["searchParams"] }) {
  // Waiting for the filters lets the server send the filtered list, not the full one first.
  const [products] = await Promise.all([getProducts(), searchParams]);
  return <Range products={products} />;
}
