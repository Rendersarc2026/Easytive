// Products, read from the store API (server/). Cached under the "catalogue" tag:
// every admin save calls updateTag("catalogue"), so the shop is right straight away.

import { cacheLife, cacheTag } from "next/cache";
import type { Product } from "@/lib/catalogue";
import { apiUrl } from "@/lib/shop";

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
  cacheLife("hours");
  cacheTag("catalogue");
  return (await read<{ products: Product[] }>("/products"))?.products ?? [];
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");
  return (await read<{ product: Product }>(`/products/${encodeURIComponent(slug)}`))?.product;
}
