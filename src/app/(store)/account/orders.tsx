"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatPaise } from "@/lib/catalogue";
import { api, type Order } from "@/lib/shop-client";

type Page = { orders: Order[]; total: number; next: number | null };
export type Orders = { page: Page | null; problem: string; load: (before?: number) => Promise<void> };

const fetchPage = (before?: number) => api<Page>("GET", `/orders${before ? `?before=${before}` : ""}`);

export function useOrders(): Orders {
  const [page, setPage] = useState<Page | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let here = true;
    fetchPage().then(
      (first) => here && setPage(first),
      (err: Error) => here && setProblem(err.message),
    );
    return () => {
      here = false;
    };
  }, []);
  /** With `before`, adds the older ones below. */
  const load = async (before?: number) => {
    setProblem("");
    try {
      const more = await fetchPage(before);
      setPage((now) => (before && now ? { ...more, orders: [...now.orders, ...more.orders] } : more));
    } catch (err) {
      setProblem((err as Error).message);
    }
  };
  return { page, problem, load };
}

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

function statusOf({ status, paymentStatus }: Order): string {
  if (status === "returned") return paymentStatus === "refund_due" ? "Returned, refund on its way" : "Returned";
  if (paymentStatus === "refund_due") return "Refund on its way";
  if (paymentStatus === "refunded") return status === "cancelled" ? "Cancelled and refunded" : "Refunded";
  return { pending: "Waiting for payment", confirmed: "Confirmed", packed: "Packed", shipped: "On its way", delivered: "Delivered", returned: "Returned", expired: "Not completed", cancelled: "Cancelled" }[status];
}

export function OrderList({ page, problem, load }: Orders) {
  const [busy, setBusy] = useState(false);
  const ask = async (before?: number) => {
    setBusy(true);
    await load(before);
    setBusy(false);
  };
  return (
    <section aria-labelledby="orders">
      <h2 id="orders">Orders</h2>
      {!page && !problem && <p role="status">Loading your orders…</p>}
      {page?.orders.length === 0 && (
        <p>
          Nothing ordered yet. <Link href="/shop">See the shop</Link>
        </p>
      )}
      {page && page.orders.length > 0 && (
        <ul className="orders">
          {page.orders.map((o) => (
            <li key={o.id}>
              <div>
                {/* A full page load on purpose: the order page reads which order it is from the address as it opens. */}
                <a href={`/order#id=${o.id}`}>{o.number}</a>
                <span className="tag">{statusOf(o)}</span>
                <p>{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
              </div>
              <div>
                <span>{formatPaise(o.totals.totalPaise)}</span>
                <p>{day.format(new Date(o.createdAt))}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
      {(problem || page?.next) && (
        <button className="text-btn" type="button" disabled={busy} onClick={() => ask(page?.next ?? undefined)}>
          {busy ? "Loading…" : problem ? "Try again" : "Show older orders"}
        </button>
      )}
    </section>
  );
}
