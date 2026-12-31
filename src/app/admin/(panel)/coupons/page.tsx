import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listCoupons, type Coupon } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { couponState } from "@/lib/coupon-form";
import { SHOP_ENABLED } from "@/lib/shop";
import { askedPage, Pager } from "../pager";
import { RowActions, RowButton, RowLink } from "../row-action";
import { setCouponOn } from "../row-actions";

export const metadata: Metadata = { title: "Coupons" };

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

function discount({ kind, value, minSubtotalPaise, maxDiscountPaise }: Coupon): string {
  const off = kind === "percent" ? `${value}% off` : `${formatPaise(value)} off`;
  return `${off}${maxDiscountPaise ? `, up to ${formatPaise(maxDiscountPaise)}` : ""}${minSubtotalPaise ? `, on orders from ${formatPaise(minSubtotalPaise)}` : ""}`;
}
function days({ startsAt, endsAt }: Coupon): string {
  const from = startsAt && day.format(new Date(startsAt));
  // Stored as the start of the day after.
  const until = endsAt && day.format(new Date(Date.parse(endsAt) - 1));
  if (from && until) return `${from} to ${until}`;
  return from ? `From ${from}` : until ? `Until ${until}` : "Always";
}

export default async function CouponsPage({ searchParams }: PageProps<"/admin/coupons">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const { coupons, ...page } = await listCoupons(askedPage((await searchParams).page));
  const now = new Date().getTime();
  return (
    <>
      <header className="bp-head">
        <h1>Coupons</h1>
        <Link className="a-btn small" href="/admin/coupons/new" prefetch={false}>
          Add coupon
        </Link>
      </header>
      {coupons.length === 0 ? (
        <div className="bp-empty">
          <h2>No coupons yet</h2>
          <p>Add one, and customers can type its code at checkout.</p>
        </div>
      ) : (
        <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Coupons table">
          <table className="pa-table">
            <thead>
              <tr>
                <th scope="col">Code</th>
                <th scope="col">Discount</th>
                <th scope="col">Days</th>
                <th scope="col">Used</th>
                <th scope="col">Given</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    <Link href={`/admin/coupons/${c.id}`} prefetch={false}>
                      {c.code}
                    </Link>
                  </th>
                  <td data-label="Discount">{discount(c)}</td>
                  <td data-label="Days">{days(c)}</td>
                  <td data-label="Used">
                    {c.uses}
                    {c.maxUses !== null && ` of ${c.maxUses}`}
                  </td>
                  <td data-label="Given" className="pa-num">{formatPaise(c.givenPaise)}</td>
                  <td data-label="Status">{couponState(c, now)}</td>
                  <td>
                    <RowActions>
                      <RowLink icon="edit" label="Edit" of={c.code} href={`/admin/coupons/${c.id}`} />
                      <RowButton
                        icon="power"
                        label={c.isActive ? "Switch off" : "Switch on"}
                        of={c.code}
                        action={setCouponOn}
                        fields={{ id: c.id, to: c.isActive ? "off" : "on" }}
                        confirm={
                          c.isActive
                            ? { title: `Switch off ${c.code}?`, message: "Customers can’t use it any more. You can switch it back on later.", mild: true }
                            : { title: `Switch on ${c.code}?`, message: "Customers can use it at checkout, within its days and limits.", mild: true }
                        }
                      />
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager of="coupons" {...page} link={(n) => `/admin/coupons?page=${n}`} />
    </>
  );
}
