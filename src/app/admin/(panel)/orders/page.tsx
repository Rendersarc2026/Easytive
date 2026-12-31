import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listOrders } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { askedPage, Pager } from "../pager";
import { SearchBox } from "../search-box";
import { paymentLabel, STATUSES, when } from "./labels";
import { OrderActions } from "./order-actions";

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
  const user = await requireUser();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const filter = FILTERS.find(([value]) => value === asked.filter)?.[0] ?? "";
  const q = String(asked.q ?? "").trim().slice(0, 100);
  const customer = String(asked.customer ?? "").trim().slice(0, 254);
  const kept = { ...(customer && { customer }), ...(q && { q }), ...(filter && { filter }) };
  const { orders, refundsDue, requestsOpen, ...page } = await listOrders({ ...kept, page: askedPage(asked.page) });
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
      <SearchBox q={q} placeholder="Order number, name, email or phone" />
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
                <th scope="col">Actions</th>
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
                  <td data-label="Placed">{when.format(new Date(o.createdAt))}</td>
                  <td data-label="Customer">
                    {o.fullName}, {o.city}
                  </td>
                  <td data-label="Packs">{o.count}</td>
                  <td data-label="Total" className="pa-num">{formatPaise(o.totalPaise)}</td>
                  <td data-label="Status">
                    {STATUSES[o.status]}
                    {o.requested && <small>{o.requested === "cancel" ? "Asked to cancel" : "Asked to return"}</small>}
                  </td>
                  <td data-label="Payment">
                    <span className={o.refundDue ? "pa-count out" : undefined}>{paymentLabel(o)}</span>
                  </td>
                  <td>
                    <OrderActions order={o} isOwner={user.access === "owner"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager of="orders" {...page} link={(n) => link({ ...kept, page: String(n) })} />
    </>
  );
}
