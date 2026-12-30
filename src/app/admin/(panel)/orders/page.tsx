import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listOrders } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { paymentLabel, STATUSES, when } from "./labels";

export const metadata: Metadata = { title: "Orders" };

const FILTERS = [
  ["", "All"],
  ["confirmed", "To pack"],
  ["packed", "Packed"],
  ["shipped", "Shipped"],
  ["delivered", "Delivered"],
  ["returned", "Returned"],
  ["pending", "Waiting for payment"],
  ["expired", "Not completed"],
  ["cancelled", "Cancelled"],
  ["request", "Asked to cancel or return"],
  ["refund", "To refund"],
];

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireUser();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const filter = FILTERS.find(([value]) => value === asked.filter)?.[0] ?? "";
  const before = /^\d{1,9}$/.test(String(asked.before)) ? String(asked.before) : "";
  const q = String(asked.q ?? "").trim().slice(0, 100);
  const customer = String(asked.customer ?? "").trim().slice(0, 254);
  const kept = { ...(customer && { customer }), ...(q && { q }), ...(filter && { filter }) };
  const { orders, refundsDue, requestsOpen, next } = await listOrders({ ...kept, ...(before && { before }) });
  const link = (query: Record<string, string>) => `/admin/orders${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ""}`;
  return (
    <>
      <header className="bp-head">
        <div>
          <h1>Orders</h1>
          {customer && (
            <p className="bp-count">
              Only from {customer}.{" "}
              <Link href="/admin/orders" prefetch={false}>
                Show everyone’s
              </Link>
            </p>
          )}
        </div>
      </header>
      {refundsDue > 0 && filter !== "refund" && (
        <div className="pa-alert">
          <strong>
            {refundsDue} {refundsDue === 1 ? "order has" : "orders have"} money to refund.
          </strong>{" "}
          <Link href="/admin/orders?filter=refund" prefetch={false}>
            See {refundsDue === 1 ? "it" : "them"}
          </Link>
        </div>
      )}
      {requestsOpen > 0 && filter !== "request" && (
        <div className="pa-alert">
          <strong>
            {requestsOpen} {requestsOpen === 1 ? "customer has" : "customers have"} asked to cancel or return.
          </strong>{" "}
          <Link href="/admin/orders?filter=request" prefetch={false}>
            See {requestsOpen === 1 ? "it" : "them"}
          </Link>
        </div>
      )}
      <search>
        <form action="/admin/orders" className="pa-find">
          {filter && <input type="hidden" name="filter" value={filter} />}
          {customer && <input type="hidden" name="customer" value={customer} />}
          <label className="a-label" htmlFor="orders-q">
            Search
          </label>
          <input key={q} className="a-input" id="orders-q" type="search" name="q" defaultValue={q} maxLength={100} placeholder="Order number, name, email or phone" autoComplete="off" enterKeyHint="search" />
          <button className="a-btn small" type="submit">
            Search
          </button>
        </form>
      </search>
      <nav className="pa-filters" aria-label="Show">
        {FILTERS.map(([value, label]) => (
          <Link key={value} href={link({ ...(customer && { customer }), ...(q && { q }), ...(value && { filter: value }) })} prefetch={false} aria-current={value === filter ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {orders.length === 0 ? (
        <div className="bp-empty">
          <h2>No orders here</h2>
          <p>{filter || q ? "None match. Check the spelling, or choose All." : "They appear as soon as someone checks out."}</p>
        </div>
      ) : (
        <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Orders table">
          <table className="pa-table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Placed</th>
                <th scope="col">Customer</th>
                <th scope="col">Packs</th>
                <th scope="col">Total</th>
                <th scope="col">Status</th>
                <th scope="col">Payment</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <th scope="row">
                    <Link href={`/admin/orders/${o.id}`} prefetch={false}>
                      {o.number}
                    </Link>
                  </th>
                  <td>{when.format(new Date(o.createdAt))}</td>
                  <td>
                    {o.fullName}, {o.city}
                  </td>
                  <td>{o.count}</td>
                  <td className="pa-num">{formatPaise(o.totalPaise)}</td>
                  <td>
                    {STATUSES[o.status]}
                    {o.requested && <small>{o.requested === "cancel" ? "Asked to cancel" : "Asked to return"}</small>}
                  </td>
                  <td>
                    <span className={o.refundDue ? "pa-count out" : undefined}>{paymentLabel(o)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && (
        <p>
          <Link className="a-btn small ghost" href={link({ ...kept, before: String(next) })} prefetch={false}>
            Older orders
          </Link>
        </p>
      )}
    </>
  );
}
