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
  ["pending", "Waiting for payment"],
  ["expired", "Not completed"],
  ["cancelled", "Cancelled"],
  ["refund", "To refund"],
];

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireUser();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const filter = FILTERS.find(([value]) => value === asked.filter)?.[0] ?? "";
  const before = /^\d{1,9}$/.test(String(asked.before)) ? String(asked.before) : "";
  const query = { ...(filter && { filter }), ...(before && { before }) };
  const { orders, refundsDue, next } = await listOrders(query);
  return (
    <>
      <header className="bp-head">
        <h1>Orders</h1>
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
      <nav className="pa-filters" aria-label="Show">
        {FILTERS.map(([value, label]) => (
          <Link key={value} href={value ? `/admin/orders?filter=${value}` : "/admin/orders"} prefetch={false} aria-current={value === filter ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {orders.length === 0 ? (
        <div className="bp-empty">
          <h2>No orders here</h2>
          <p>{filter ? "None match this choice." : "They appear as soon as someone checks out."}</p>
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
                  <td>{STATUSES[o.status]}</td>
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
          <Link className="a-btn small ghost" href={`/admin/orders?${new URLSearchParams({ ...(filter && { filter }), before: String(next) })}`} prefetch={false}>
            Older orders
          </Link>
        </p>
      )}
    </>
  );
}
