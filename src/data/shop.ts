// Products, read from the store API (server/). Cached under the "catalogue" tag:
// every admin save calls updateTag("catalogue"), so the shop is right straight away.
// Orders change stock without telling the site, so copies are also renewed every
// minute, and a product's page asks for its stock itself (pack-picker.tsx).

import { cacheLife, cacheTag } from "next/cache";
import type { Product } from "@/lib/catalogue";
import { apiUrl } from "@/lib/shop";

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

/** Everything on sale, in shop order. */
export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife(life);
  cacheTag("catalogue");
  return (await read<{ products: Product[] }>("/products"))?.products ?? [];
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  "use cache";
  cacheLife(life);
  cacheTag("catalogue");
  return (await read<{ product: Product }>(`/products/${encodeURIComponent(slug)}`))?.product;
}
