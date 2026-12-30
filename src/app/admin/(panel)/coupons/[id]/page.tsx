import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listCoupons } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { CouponForm } from "../coupon-form";

export const metadata: Metadata = { title: "Coupon" };

export default async function CouponPage({ params }: PageProps<"/admin/coupons/[id]">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const { id } = await params;
  const coupon = (await listCoupons()).find((c) => c.id === id);
  if (!coupon) notFound();
  return (
    <>
      <Link className="a-linkbtn" href="/admin/coupons" prefetch={false}>
        All coupons
      </Link>
      <header className="bp-head">
        <div>
          <h1>{coupon.code}</h1>
          <p className="bp-count">
            {coupon.uses === 0 ? "Not used yet." : `Used on ${coupon.uses} ${coupon.uses === 1 ? "order" : "orders"}, ${formatPaise(coupon.givenPaise)} off in total.`} Changes don’t affect orders already placed.
          </p>
        </div>
      </header>
      <CouponForm coupon={coupon} />
    </>
  );
}
