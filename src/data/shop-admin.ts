// The admin's calls to the store API. Server only: the session token never
// reaches the browser's code. The API checks the session itself on every call.

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp } from "@/lib/rate-limit";
import { ADMIN_COOKIE } from "@/lib/session";
import { apiUrl } from "@/lib/shop";
import type { ProductBody } from "@/lib/product-form";

export type AdminVariant = { id: string; sku: string; name: string; pricePaise: number; mrpPaise: number; weightGrams: number | null; stock: number; lowStockAt: number };
export type AdminProduct = Omit<ProductBody, "variants" | "category"> & {
  id: string;
  slug: string;
  category: { slug: string; name: string };
  variants: AdminVariant[];
  images: { id: string; mediaKey: string; alt: string }[];
};

/** A request the API turned down. `code` and `path` choose the message shown; the text sent is never repeated. */
export class StoreApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly paths: string[],
  ) {
    super(`Store API answered ${status} ${code}`);
  }
}

async function call<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: object): Promise<T> {
  const res = await fetch(`${apiUrl(process.env)}/api/v1/admin${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${(await cookies()).get(ADMIN_COOKIE)?.value ?? ""}`,
      "X-Forwarded-For": await clientIp(),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401) redirect("/admin/login");
  if (res.status === 204) return undefined as T;
  const data = await res.json();
  if (!res.ok) throw new StoreApiError(res.status, data.error?.code ?? "unknown", (data.error?.details ?? []).map((d: { path: string }) => d.path));
  return data as T;
}

export const listProducts = async () => (await call<{ products: AdminProduct[] }>("GET", "/products")).products;

export async function getAdminProduct(id: string): Promise<AdminProduct | null> {
  try {
    return (await call<{ product: AdminProduct }>("GET", `/products/${encodeURIComponent(id)}`)).product;
  } catch (err) {
    // 400: an address that isn't an id at all.
    if (err instanceof StoreApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

export const createProduct = async (body: ProductBody) => (await call<{ product: AdminProduct }>("POST", "/products", body)).product;
export const updateProduct = async (id: string, body: ProductBody) => (await call<{ product: AdminProduct }>("PUT", `/products/${id}`, body)).product;
export const deleteProduct = (id: string) => call<void>("DELETE", `/products/${id}`);
export const addProductImage = (id: string, image: { mediaKey: string; alt: string }) => call<object>("POST", `/products/${id}/images`, image);
export const deleteProductImage = (id: string) => call<void>("DELETE", `/images/${id}`);
export const changeStock = (variantId: string, change: { delta: number; reason: string; note: string }) => call<{ stock: number }>("POST", `/variants/${variantId}/stock`, change);

export type StockChange = { id: string; pack: string; delta: number; stockAfter: number; reason: string; note: string; createdAt: string; by: string | null };
export const listStockChanges = async (productId: string) => (await call<{ movements: StockChange[] }>("GET", `/products/${productId}/stock`)).movements;

/** Packs at or below their low-stock level, emptiest first. */
export const stockAlerts = (products: AdminProduct[]) =>
  products
    .flatMap((p) => p.variants.filter((v) => v.stock <= v.lowStockAt).map((v) => ({ product: p.name, pack: v.name, stock: v.stock })))
    .sort((a, b) => a.stock - b.stock);
