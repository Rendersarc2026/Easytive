"use client";

import { formatPaise } from "@/lib/catalogue";
import type { Totals } from "@/lib/shop-client";
import { useShopText } from "./ShopText";

export function TotalsList({ totals, label: last = "total" }: { totals: Totals; label?: "total" | "paid" | "toPay" }) {
  const t = useShopText().t.totals;
  const rows = [
    [t.subtotal, formatPaise(totals.subtotalPaise)],
    ...(totals.discountPaise ? [[t.discount, `−${formatPaise(totals.discountPaise)}`]] : []),
    [t.delivery, totals.shippingPaise ? formatPaise(totals.shippingPaise) : t.free],
    ...(totals.codFeePaise ? [[t.codFee, formatPaise(totals.codFeePaise)]] : []),
    [t[last], formatPaise(totals.totalPaise)],
  ];
  return (
    <dl className="sum-totals">
      {rows.map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <bdi>{amount}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
