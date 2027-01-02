// The admin's calls to the store API. Server only: the session token never
// reaches the browser's code. The API checks the session itself on every call.

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp } from "@/lib/rate-limit";
import { readRows, ROWS_COOKIE } from "@/lib/rows";
import { ADMIN_COOKIE } from "@/lib/session";
import { apiUrl } from "@/lib/shop";
import type { CouponBody } from "@/lib/coupon-form";
import type { ProductBody } from "@/lib/product-form";
import type { Settings } from "@/lib/settings-form";
import type { Order } from "@/lib/shop-client";
import type { Page } from "../../server/src/shared/pages";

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

async function request(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: object, waitMs = 10_000): Promise<Response> {
  const res = await fetch(`${apiUrl(process.env)}/api/v1/admin${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${(await cookies()).get(ADMIN_COOKIE)?.value ?? ""}`,
      "X-Forwarded-For": await clientIp(),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(waitMs),
  });
  if (res.status === 401) redirect("/admin/login");
  if (res.ok) return res;
  const { error } = await res.json();
  throw new StoreApiError(res.status, error?.code ?? "unknown", (error?.details ?? []).map((d: { path: string }) => d.path));
}

async function call<T>(...args: Parameters<typeof request>): Promise<T> {
  const res = await request(...args);
  return res.status === 204 ? (undefined as T) : res.json();
}

/** One page of a list, with as many rows as were chosen under the tables. */
async function callPage<T>(path: string, query: Record<string, string>): Promise<T> {
  const size = readRows((await cookies()).get(ROWS_COOKIE)?.value);
  return call<T>("GET", `${path}?${new URLSearchParams({ ...query, size: String(size) })}`);
}

/** Null when there is no such thing. A 400 is an address that isn't an id at all. */
const orNull = (err: unknown): null => {
  if (err instanceof StoreApiError && (err.status === 404 || err.status === 400)) return null;
  throw err;
};

/** One page of products. `low` names the emptiest packs at or below their low-stock level; `lowTotal` counts them all. */
export type ProductPage = { products: AdminProduct[]; showing: number; lowTotal: number; low: { product: string; pack: string; stock: number }[] } & Page;
export const listProducts = (page = "1") => callPage<ProductPage>("/products", { page });
export const listCategories = async () => (await call<{ categories: string[] }>("GET", "/categories")).categories;

export const getAdminProduct = (id: string): Promise<AdminProduct | null> =>
  call<{ product: AdminProduct }>("GET", `/products/${encodeURIComponent(id)}`).then((res) => res.product, orNull);

export const createProduct = async (body: ProductBody) => (await call<{ product: AdminProduct }>("POST", "/products", body)).product;
export const showProduct = (id: string, isLive: boolean) => call<void>("PUT", `/products/${encodeURIComponent(id)}/live`, { isLive });
export const updateProduct = async (id: string, body: ProductBody) => (await call<{ product: AdminProduct }>("PUT", `/products/${id}`, body)).product;
export const deleteProduct = (id: string) => call<void>("DELETE", `/products/${id}`);
export const addProductImage = (id: string, image: { mediaKey: string; alt: string }) => call<object>("POST", `/products/${id}/images`, image);
export const deleteProductImage = (id: string) => call<void>("DELETE", `/images/${id}`);
export const changeStock = (variantId: string, change: { delta: number; reason: string; note: string }) => call<{ stock: number }>("POST", `/variants/${variantId}/stock`, change);

export type StockChange = { id: string; pack: string; delta: number; stockAfter: number; reason: string; note: string; createdAt: string; by: string | null };
export const listStockChanges = (productId: string, page: string) => callPage<{ movements: StockChange[] } & Page>(`/products/${productId}/stock`, { page });

// ---- Orders --------------------------------------------------------------------------

export type OrderRow = Pick<Order, "id" | "number" | "createdAt" | "status" | "method" | "paymentStatus"> & { refundDue: boolean; requested: "cancel" | "return" | null; fullName: string; city: string; count: number; totalPaise: number };
export type AdminOrder = Order & {
  holdExpiresAt: string | null;
  skus: Record<string, string>;
  events: { id: string; type: string; detail: string; createdAt: string; by: string | null }[];
  payments: { id: string; status: string; method: string; amountPaise: number; providerOrderId: string | null; providerPaymentId: string | null; refundId: string }[];
  /** What the customer was told, oldest first. */
  messages: { id: string; channel: string; kind: string; status: "waiting" | "sending" | "sent" | "failed" | "dropped"; createdAt: string; dueAt: string; sentAt: string | null; tries: number; canResend: boolean }[];
};

export const listOrders = (query: Record<string, string>) => callPage<{ orders: OrderRow[]; refundsDue: number; toPack: number; requestsOpen: number } & Page>("/orders", query);
export const getOrder = (id: string): Promise<AdminOrder | null> => call<{ order: AdminOrder }>("GET", `/orders/${encodeURIComponent(id)}`).then((res) => res.order, orNull);
/** These may wait for Razorpay or the email service, which can take a while to answer. */
const REFUND_WAIT_MS = 45_000;
export type OrderStep = { action: string; from: string; courier?: string; trackingNumber?: string; cashReceived?: boolean; restock?: boolean; reason?: string };
export const stepOrder = (id: string, step: OrderStep) => call<object>("POST", `/orders/${encodeURIComponent(id)}/step`, step, REFUND_WAIT_MS);
export const answerRequest = (id: string, body: { accept: boolean; answer: string }) => call<object>("POST", `/orders/${encodeURIComponent(id)}/request`, body);
export const refundOrder = (id: string) => call<object>("POST", `/orders/${encodeURIComponent(id)}/refund`, {}, REFUND_WAIT_MS);
export const resendMessage = (id: string, messageId: string) => call<object>("POST", `/orders/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/send`, {}, REFUND_WAIT_MS);
export const getInvoice = (id: string): Promise<Response | null> => request("GET", `/orders/${encodeURIComponent(id)}/invoice.pdf`).catch(orNull);

// ---- Customers and sales --------------------------------------------------------------

export type CustomerRow = { email: string; name: string; hasAccount: boolean; isBlocked: boolean; orders: number; spentPaise: number; lastOrderAt: string | null };
export const blockCustomer = (email: string, blocked: boolean) => call<void>("PUT", "/customers/block", { email, blocked });
export type CustomerPage = { customers: CustomerRow[] } & Page;
export function listCustomers(query: { q: string; page: string }): Promise<CustomerPage> {
  return callPage<CustomerPage>("/customers", query);
}

export type Period = { from: string; to: string };
export type Sales = Period & {
  orders: number;
  salesPaise: number;
  discountPaise: number;
  shippingPaise: number;
  cashFeePaise: number;
  onlinePaise: number;
  cashPaise: number;
  cashDuePaise: number;
  cancelledOrders: number;
  cancelledPaise: number;
  days: { rows: { day: string; orders: number; paise: number }[] } & Page;
  products: { rows: { name: string; packName: string; quantity: number; paise: number }[] } & Page;
};
export const getSales = async (query: Period & { productsPage: string; daysPage: string }) => (await callPage<{ sales: Sales }>("/sales", query)).sales;
/** Null when the period makes no sense. */
export const getSalesFile = (period: Period): Promise<Response | null> => request("GET", `/sales.csv?${new URLSearchParams(period)}`, undefined, 60_000).catch(orNull);

// ---- Coupons -------------------------------------------------------------------------

export type Coupon = CouponBody & { id: string; code: string; uses: number; givenPaise: number };
export const listCoupons = (page: string) => callPage<{ coupons: Coupon[] } & Page>("/coupons", { page });
export const getCoupon = (id: string): Promise<Coupon | null> => call<{ coupon: Coupon }>("GET", `/coupons/${encodeURIComponent(id)}`).then((res) => res.coupon, orNull);
export const createCoupon = (body: CouponBody & { code: string }) => call<object>("POST", "/coupons", body);
export const switchCoupon = (id: string, isActive: boolean) => call<void>("PUT", `/coupons/${encodeURIComponent(id)}/on`, { isActive });
export const updateCoupon = (id: string, body: CouponBody) => call<object>("PUT", `/coupons/${encodeURIComponent(id)}`, body);

// ---- Settings ------------------------------------------------------------------------

export const getSettings = async () => (await call<{ settings: Settings }>("GET", "/settings")).settings;
export const saveSettings = (body: Settings) => call<object>("PUT", "/settings", body);
