"use client";

// What the browser knows about the shopper: the bag, the account and the saved
// products. One request per visit (GET /api/v1/me), shared by every component
// through useShop(). The server decides everything; this only shows it.

import { useSyncExternalStore } from "react";
import { translateProblem, type Problems } from "@/i18n/problems";
import type { Availability } from "./catalogue";

export type CartItem = {
  variantId: string;
  slug: string | null;
  name: string;
  descriptor: string;
  packName: string;
  image: { src: string; alt: string } | null;
  pricePaise: number;
  mrpPaise: number;
  quantity: number;
  wanted: number;
  max: number;
  availability: Availability;
};
export type Cart = { items: CartItem[]; count: number; subtotalPaise: number; freeDelivery: { fromPaise: number; remainingPaise: number } };
export type Customer = { email: string; name: string };
export type Totals = { subtotalPaise: number; discountPaise: number; shippingPaise: number; codFeePaise: number; totalPaise: number };
export type Order = {
  id: string;
  number: string;
  status: "pending" | "confirmed" | "packed" | "shipped" | "delivered" | "returned" | "expired" | "cancelled";
  method: "razorpay" | "cod";
  paymentStatus: "unpaid" | "paid" | "refund_due" | "refunded";
  createdAt: string;
  email: string;
  address: Omit<Address, "id" | "isDefault">;
  items: { variantId: string; name: string; packName: string; quantity: number; unitPricePaise: number }[];
  totals: Totals;
  /** Newest first. */
  requests: { kind: "cancel" | "return"; status: "open" | "accepted" | "declined"; reason: string; answer: string; createdAt: string }[];
  /** What can still be asked for. Only on the order's own page. */
  ask?: { cancel: boolean; returnUntil: string | null; openedAccepted: boolean; customerPaysReturn: boolean };
  courier: string;
  trackingNumber: string;
  couponCode: string | null;
  invoice: { number: string; isSample: boolean } | null;
};
export type Address = { id: string; fullName: string; phone: string; line1: string; line2: string; city: string; stateCode: string; pincode: string; isDefault: boolean };
type Me = { customer: Customer | null; cart: Cart; wishlist: string[] | null };
type Shop = { status: "loading" | "ready" | "failed"; customer: Customer | null; cart: Cart | null; saved: string[] };

export class ShopError extends Error {
  constructor(
    message: string,
    readonly code: string,
    /** Field name to message, for forms. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** The page's translations of the API's messages, which are in English. Set by <ShopText>. */
let problems: Problems | null = null;
export const setProblems = (words: Problems | null) => {
  problems = words;
};
export const inPageLanguage = (message: string, isField = false) => translateProblem(message, problems, isField);

const LOADING: Shop = { status: "loading", customer: null, cart: null, saved: [] };
let shop = LOADING;
const listeners = new Set<() => void>();

function update(change: Partial<Shop>) {
  shop = { ...shop, ...change };
  listeners.forEach((tell) => tell());
}

/** `orderKey` opens an order without signing in. It goes in a header, never in an address that might be logged. */
export async function send(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: object, orderKey?: string): Promise<Response> {
  const headers = { ...(body && { "Content-Type": "application/json" }), ...(orderKey && { "X-Order-Key": orderKey }) };
  try {
    // Longer than the shop itself waits for the payment service.
    return await fetch(`/api/v1${path}`, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new ShopError(inPageLanguage("We couldn't reach the shop. Check your connection and try again."), "offline");
  }
}

export async function api<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: object, orderKey?: string): Promise<T> {
  const res = await send(method, path, body, orderKey);
  const data = await res.json().catch(() => null);
  if (res.ok) return data as T;
  const error = data?.error as { code: string; message: string; details?: { path: string; message: string }[] } | undefined;
  const fields = Object.fromEntries((error?.details ?? []).map((d) => [d.path.replace(/^body\./, ""), inPageLanguage(d.message, true)]));
  throw new ShopError(inPageLanguage(error?.message ?? "Something went wrong. Please try again."), error?.code ?? "unknown", fields);
}

// ---- A guest's saved products, kept on this device ------------------------------

const SAVED_KEY = "easytive.saved";

function readSaved(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((s): s is string => typeof s === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)).slice(0, 100) : [];
  } catch {
    return []; // Storage switched off, or not our data.
  }
}

function writeSaved(slugs: string[]) {
  try {
    if (slugs.length) localStorage.setItem(SAVED_KEY, JSON.stringify(slugs));
    else localStorage.removeItem(SAVED_KEY);
  } catch {
    // Still saved for this visit.
  }
}

// ---- Loading and changing --------------------------------------------------------

let loadedAt = 0;

/** Takes in the server's view, and hands a guest's saved products to the account they signed in to. */
export async function accept(me: Me) {
  loadedAt = Date.now();
  const onDevice = readSaved();
  update({ status: "ready", customer: me.customer, cart: me.cart, saved: me.wishlist ?? onDevice });
  if (me.customer && onDevice.length) {
    try {
      const { wishlist } = await api<{ wishlist: string[] }>("POST", "/wishlist", { slugs: onDevice });
      writeSaved([]);
      update({ saved: wishlist });
    } catch {
      // They are signed in all the same. The device keeps its copy for the next page load.
    }
  }
}

export async function reload() {
  try {
    await accept(await api<Me>("GET", "/me"));
  } catch {
    if (shop.status !== "ready") update({ status: "failed" });
  }
}

// Changes run one after another, so two quick clicks can't start two bags or
// show an older answer last.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => {});
  return run;
}

const changeCart = (method: "POST" | "PUT", path: string, body: object) =>
  inTurn(async () => {
    const { cart } = await api<{ cart: Cart }>(method, path, body);
    update({ cart });
    return cart;
  });

export const addToBag = (variantId: string, quantity = 1) => changeCart("POST", "/cart/items", { variantId, quantity });
export const setQuantity = (variantId: string, quantity: number) => changeCart("PUT", `/cart/items/${variantId}`, { quantity });

export const setSaved = (slug: string, on: boolean) =>
  inTurn(async () => {
    if (shop.customer) {
      const { wishlist } = await api<{ wishlist: string[] }>(on ? "PUT" : "DELETE", `/wishlist/${slug}`);
      update({ saved: wishlist });
    } else {
      const saved = [...(on ? [slug] : []), ...readSaved().filter((s) => s !== slug)];
      writeSaved(saved);
      update({ saved });
    }
  });

export const setCustomer = (customer: Customer) => update({ customer });

/** Sign in, sign out and choosing a password all answer with the whole new state. */
export const enter = (path: "/auth/sign-in" | "/auth/sign-out" | "/auth/password", body?: object) => inTurn(async () => accept(await api<Me>("POST", path, body)));

const STALE_MS = 30_000;
const onVisible = () => {
  if (document.visibilityState === "visible" && Date.now() - loadedAt > STALE_MS) void inTurn(reload);
};

function subscribe(tell: () => void) {
  if (listeners.size === 0) {
    if (shop.status === "loading") void inTurn(reload);
    // Another tab, or another day: look again.
    document.addEventListener("visibilitychange", onVisible);
  }
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
    if (listeners.size === 0) document.removeEventListener("visibilitychange", onVisible);
  };
}

export const useShop = (): Shop => useSyncExternalStore(subscribe, () => shop, () => LOADING);
