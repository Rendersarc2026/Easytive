import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoader } from "@/components/PageLoader";
import { ProductCard, SampleNote } from "@/components/shop/ProductCard";
import { getProducts } from "@/data/shop";
import { categoriesOf, filterProducts, readFilters, SORTS, type Filters } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { siteOpenGraph } from "@/lib/site";

// Category, search and sort live in the address (/shop?category=night&sort=price-low),
// so a filtered list can be shared, and works without JavaScript.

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
        <Range searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function address({ category, q, sort }: Filters): string {
  const query = new URLSearchParams();
  if (category) query.set("category", category);
  if (q) query.set("q", q);
  if (sort !== "featured") query.set("sort", sort);
  return `/shop${query.size ? `?${query}` : ""}`;
}

async function Range({ searchParams }: { searchParams: PageProps<"/shop">["searchParams"] }) {
  const [products, filters] = [await getProducts(), readFilters(await searchParams)];
  const shown = filterProducts(products, filters);
  const categories = [{ slug: "", name: "All" }, ...categoriesOf(products)];
  return (
    <>
      <div className="shop-bar">
        <nav className="cats" aria-label="Categories">
          {categories.map((c) => (
            <Link key={c.slug} href={address({ ...filters, category: c.slug })} aria-current={c.slug === filters.category ? "page" : undefined} scroll={false}>
              {c.name}
            </Link>
          ))}
        </nav>
        <search>
          {/* Keyed, so the fields follow the address when a category link or Back changes it. */}
          <form action="/shop" className="shop-find" key={address(filters)}>
            {filters.category && <input type="hidden" name="category" value={filters.category} />}
            <div>
              <label htmlFor="shop-q">Search</label>
              <input id="shop-q" type="search" name="q" defaultValue={filters.q} maxLength={80} autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
            </div>
            <div>
              <label htmlFor="shop-sort">Sort by</label>
              <select id="shop-sort" name="sort" defaultValue={filters.sort}>
                {Object.entries(SORTS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn" type="submit">
              Show
            </button>
          </form>
        </search>
      </div>
      <SampleNote products={products} />
      <p className="shop-count" role="status">
        {shown.length} {shown.length === 1 ? "product" : "products"}
        {filters.q && ` for “${filters.q}”`}
      </p>
      {shown.length > 0 ? (
        <div className="grid">
          {shown.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      ) : (
        <div className="shop-empty">
          <h2>Nothing matches that</h2>
          <p>Try an ingredient, such as cranberry, or see the full range.</p>
          <Link className="btn btn-dark" href="/shop">
            See all products
          </Link>
        </div>
      )}
    </>
  );
}
