import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";
import { CouponForm } from "../coupon-form";

export const metadata: Metadata = { title: "Add coupon" };

export default async function NewCouponPage() {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  return (
    <>
      <Link className="a-linkbtn" href="/admin/coupons" prefetch={false}>
        All coupons
      </Link>
      <header className="bp-head">
        <h1>Add coupon</h1>
      </header>
      <CouponForm />
    </>
  );
}
