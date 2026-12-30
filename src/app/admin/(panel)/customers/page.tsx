import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listCustomers } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";

export const metadata: Metadata = { title: "Customers" };

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const q = String(asked.q ?? "").trim().slice(0, 100);
  const page = /^[1-9]\d{0,3}$/.test(String(asked.page)) ? Number(asked.page) : 1;
  const { customers, more } = await listCustomers({ q, page: String(page) });
  const link = (n: number) => `/admin/customers?${new URLSearchParams({ ...(q && { q }), page: String(n) })}`;
  return (
    <>
      <header className="bp-head">
        <h1>Customers</h1>
      </header>
      <search>
        <form action="/admin/customers" className="pa-find">
          <label className="a-label" htmlFor="customers-q">
            Search
          </label>
          <input key={q} className="a-input" id="customers-q" type="search" name="q" defaultValue={q} maxLength={100} placeholder="Name or email" autoComplete="off" enterKeyHint="search" />
          <button className="a-btn small" type="submit">
            Search
          </button>
        </form>
      </search>
      {customers.length === 0 ? (
        <div className="bp-empty">
          <h2>No customers here</h2>
          <p>{q ? "None match. Check the spelling." : "They appear once someone makes an account or places an order."}</p>
        </div>
      ) : (
        <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Customers table">
          <table className="pa-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Account</th>
                <th scope="col">Orders</th>
                <th scope="col">Spent</th>
                <th scope="col">Last order</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.email}>
                  <th scope="row">{c.name}</th>
                  <td>{c.email}</td>
                  <td>{c.hasAccount ? "Yes" : "Guest"}</td>
                  <td>
                    {c.lastOrderAt ? (
                      <Link href={`/admin/orders?${new URLSearchParams({ customer: c.email })}`} prefetch={false} aria-label={`See the orders of ${c.name}`}>
                        {c.orders}
                      </Link>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="pa-num">{formatPaise(c.spentPaise)}</td>
                  <td>{c.lastOrderAt ? day.format(new Date(c.lastOrderAt)) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="a-cardhint">Cancelled and returned orders are not counted.</p>
      {(page > 1 || more) && (
        <p className="a-actions">
          {page > 1 && (
            <Link className="a-btn small ghost" href={link(page - 1)} prefetch={false}>
              Previous
            </Link>
          )}
          {more && (
            <Link className="a-btn small ghost" href={link(page + 1)} prefetch={false}>
              Next
            </Link>
          )}
        </p>
      )}
    </>
  );
}
