import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSales } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { presets, readPeriod } from "@/lib/sales-period";
import { SHOP_ENABLED } from "@/lib/shop";
import { askedPage, Pager } from "../pager";

export const metadata: Metadata = { title: "Sales" };

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const show = (iso: string) => day.format(new Date(iso));

export default async function SalesPage({ searchParams }: PageProps<"/admin/sales">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const now = new Date().getTime();
  const { from, to, problem } = readPeriod(asked.from, asked.to, now);
  const s = await getSales({ from, to, productsPage: askedPage(asked.products), daysPage: askedPage(asked.days) });
  const at = (pages: { products?: number; days?: number }) => `/admin/sales?${new URLSearchParams({ from, to, products: String(pages.products ?? s.products.page), days: String(pages.days ?? s.days.page) })}`;
  const facts = [
    ["Sales", formatPaise(s.salesPaise)],
    ["Orders", String(s.orders)],
    ["Average order", formatPaise(s.orders ? Math.round(s.salesPaise / s.orders) : 0)],
    ["Paid online", formatPaise(s.onlinePaise)],
    ["Cash on delivery", `${formatPaise(s.cashPaise)}${s.cashDuePaise ? `, ${formatPaise(s.cashDuePaise)} not received yet` : ""}`],
    ["Delivery charges", formatPaise(s.shippingPaise)],
    ...(s.cashFeePaise ? [["Cash on delivery fees", formatPaise(s.cashFeePaise)]] : []),
    ["Coupons gave away", formatPaise(s.discountPaise)],
    ["Cancelled or returned", `${s.cancelledOrders} ${s.cancelledOrders === 1 ? "order" : "orders"}, ${formatPaise(s.cancelledPaise)}`],
  ];
  return (
    <>
      <header className="bp-head">
        <div>
          <h1>Sales</h1>
          <p className="bp-count">{from === to ? show(from) : `${show(from)} to ${show(to)}`}</p>
        </div>
        <a className="a-btn small" href={`/admin/sales/export?${new URLSearchParams({ from, to })}`}>
          Download for accountant
        </a>
      </header>
      <nav className="pa-filters" aria-label="Period">
        {presets(now).map((p) => (
          <Link key={p.label} href={`/admin/sales?${new URLSearchParams({ from: p.from, to: p.to })}`} prefetch={false} aria-current={p.from === from && p.to === to ? "page" : undefined}>
            {p.label}
          </Link>
        ))}
      </nav>
      <form action="/admin/sales" className="pa-period" key={`${from} ${to}`}>
        <div className="a-field">
          <label className="a-label" htmlFor="sales-from">
            First day
          </label>
          <input className="a-input" id="sales-from" type="date" name="from" defaultValue={from} required />
        </div>
        <div className="a-field">
          <label className="a-label" htmlFor="sales-to">
            Last day
          </label>
          <input className="a-input" id="sales-to" type="date" name="to" defaultValue={to} required />
        </div>
        <button className="a-btn small" type="submit">
          Show
        </button>
      </form>
      {problem && (
        <p className="a-error" role="alert">
          {problem}
        </p>
      )}
      <div className="a-cards">
        <div className="a-card">
          <h2>Summary</h2>
          <dl className="pa-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="a-cardhint">Counted on the day an order was confirmed. Cancelled and returned orders are left out of every other figure. Prices include GST.</p>
        </div>
        {s.orders > 0 && (
          <>
            <div className="a-card">
              <h2>By product</h2>
              <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Sales by product">
                <table className="pa-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Packs sold</th>
                      <th scope="col">Sales after discount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.products.rows.map((p, i) => (
                      <tr key={i}>
                        <th scope="row">
                          {p.name}, {p.packName}
                        </th>
                        <td data-label="Packs sold">{p.quantity}</td>
                        <td data-label="Sales" className="pa-num">{formatPaise(p.paise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager of="products" {...s.products} link={(n) => at({ products: n })} stay />
            </div>
            <div className="a-card">
              <h2>By day</h2>
              <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Sales by day">
                <table className="pa-table">
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">Orders</th>
                      <th scope="col">Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.days.rows.map((d) => (
                      <tr key={d.day}>
                        <th scope="row">{show(d.day)}</th>
                        <td data-label="Orders">{d.orders}</td>
                        <td data-label="Sales" className="pa-num">{formatPaise(d.paise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager of="days" {...s.days} link={(n) => at({ days: n })} stay />
            </div>
          </>
        )}
      </div>
    </>
  );
}
