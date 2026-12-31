import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listCustomers } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { askedPage, Pager } from "../pager";
import { RowActions, RowButton, RowLink } from "../row-action";
import { setCustomerBlocked } from "../row-actions";
import { SearchBox } from "../search-box";

export const metadata: Metadata = { title: "Customers" };

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const q = String(asked.q ?? "").trim().slice(0, 100);
  const { customers, ...page } = await listCustomers({ q, page: askedPage(asked.page) });
  return (
    <>
      <header className="bp-head">
        <h1>Customers</h1>
      </header>
      <SearchBox q={q} placeholder="Name or email" />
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
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.email}>
                  <th scope="row">
                    {c.name}
                    {c.isBlocked && <small>Blocked</small>}
                  </th>
                  <td data-label="Email">{c.email}</td>
                  <td data-label="Account">{c.hasAccount ? "Yes" : "Guest"}</td>
                  <td data-label="Orders">
                    {c.lastOrderAt ? (
                      <Link href={`/admin/orders?${new URLSearchParams({ customer: c.email })}`} prefetch={false} aria-label={`See the orders of ${c.name}`}>
                        {c.orders}
                      </Link>
                    ) : (
                      0
                    )}
                  </td>
                  <td data-label="Spent" className="pa-num">{formatPaise(c.spentPaise)}</td>
                  <td data-label="Last order">{c.lastOrderAt ? day.format(new Date(c.lastOrderAt)) : "-"}</td>
                  <td>
                    <RowActions>
                      {c.lastOrderAt && <RowLink icon="orders" label="See orders" of={c.name} href={`/admin/orders?${new URLSearchParams({ customer: c.email })}`} />}
                      {c.isBlocked ? (
                        <RowButton
                          icon="allow"
                          label="Unblock"
                          of={c.name}
                          action={setCustomerBlocked}
                          fields={{ id: c.email, to: "off" }}
                          confirm={{ title: `Unblock ${c.name}?`, message: `${c.email} will be able to sign in and order again.`, mild: true }}
                        />
                      ) : (
                        <RowButton
                          icon="block"
                          label="Block"
                          of={c.name}
                          action={setCustomerBlocked}
                          fields={{ id: c.email, to: "on" }}
                          confirm={{ title: `Block ${c.name}?`, message: `${c.email} is signed out at once, and can’t sign in or place new orders. Orders already placed don’t change. You can unblock them later.` }}
                        />
                      )}
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager of="customers" {...page} link={(n) => `/admin/customers?${new URLSearchParams({ ...(q && { q }), page: String(n) })}`} />
      <p className="a-cardhint">Cancelled and returned orders are not counted.</p>
    </>
  );
}
