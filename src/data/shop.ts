// Products, read from the store API (server/). Cached under the "catalogue" tag:
// every admin save calls updateTag("catalogue"), so the shop is right straight away.
// Orders change stock without telling the site, so copies are also renewed every
// minute, and a product's page asks for its stock itself (pack-picker.tsx).

import { cacheLife, cacheTag } from "next/cache";
import type { Category, Product, ProductCard, Sort } from "@/lib/catalogue";
import { apiUrl } from "@/lib/shop";
import type { Page } from "../../server/src/shared/pages";

/**
 * Renewed in the background after a minute. Good for a day if the API is down.
 * `stale` is how long a visitor's own browser may reuse it. Under 5 minutes,
 * Next.js leaves it out of the part of a page it can show at once, and warns.
 */
const life = { stale: 300, revalidate: 60, expire: 86_400 };

async function read<T>(path: string): Promise<T | undefined> {
  const res = await fetch(`${apiUrl(process.env)}/api/v1${path}`, { signal: AbortSignal.timeout(10_000) });
  if (res.status === 404) return undefined;
  // Thrown, not cached: pages already built keep showing their last good copy.
  if (!res.ok) throw new Error(`Store API: ${path} answered ${res.status}`);
  return (await res.json()) as T;
}

export type ProductPage = { products: ProductCard[] } & Page;

/**
 * One page of the shop. Not for searches: visitors can type anything, so those go
 * from their browser to the API and are never kept here.
 */
export async function getProductPage(category = "", sort: Sort = "featured", page = 1): Promise<ProductPage> {
  "use cache";
  cacheLife(life);
  cacheTag("catalogue");
  const query = new URLSearchParams({ ...(category && { category }), sort, page: String(page) });
  return (await read<ProductPage>(`/products?${query}`))!;
}

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife(life);
  cacheTag("catalogue");
  return (await read<{ categories: Category[] }>("/categories"))!.categories;
}

/** The address and date of every real product, for search engines. */
export async function getSitemapProducts(): Promise<{ slug: string; updatedAt: string }[]> {
  "use cache";
  cacheLife(life);
  cacheTag("catalogue");
  return (await read<{ products: { slug: string; updatedAt: string }[] }>("/sitemap"))!.products;
}

/** Anything else in the address (/shop/UTI) is no product. The API would call it a bad request, not a missing page. */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function getProduct(slug: string): Promise<Product | undefined> {
  "use cache";
  cacheLife(life);
  cacheTag("catalogue");
  if (!SLUG.test(slug) || slug.length > 140) return undefined;
  return (await read<{ product: Product }>(`/products/${encodeURIComponent(slug)}`))?.product;
}
