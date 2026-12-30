import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoader } from "@/components/PageLoader";
import { getCategories, getProductPage } from "@/data/shop";
import { readFilters, shopAddress } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { siteOpenGraph } from "@/lib/site";
import { Range } from "./range";

// Category, search and sort live in the address (/shop?category=night&sort=price-low),
// so a filtered list can be shared. range.tsx changes it as the visitor
// types or picks, and asks the API for one page of what matches.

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

/** Pages further in are asked for by the browser. Robots could otherwise fill the cache with them. */
const PAGES_KEPT = 100;

async function Products({ searchParams }: { searchParams: PageProps<"/shop">["searchParams"] }) {
  const [categories, filters] = [await getCategories(), readFilters(await searchParams)];
  const { category, q, sort, page } = filters;
  // A search is asked for by the browser too: see getProductPage.
  const here = !q && page <= PAGES_KEPT && (!category || categories.some((c) => c.slug === category));
  return <Range categories={categories} first={here ? { address: shopAddress(filters), page: await getProductPage(category, sort, page) } : null} />;
}
