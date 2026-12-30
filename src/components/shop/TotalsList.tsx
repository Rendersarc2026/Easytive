import { formatPaise } from "@/lib/catalogue";
import type { Totals } from "@/lib/shop-client";

export function TotalsList({ totals: t, totalLabel = "Total" }: { totals: Totals; totalLabel?: string }) {
  const rows = [
    ["Subtotal", formatPaise(t.subtotalPaise)],
    ...(t.discountPaise ? [["Discount", `−${formatPaise(t.discountPaise)}`]] : []),
    ["Delivery", t.shippingPaise ? formatPaise(t.shippingPaise) : "Free"],
    ...(t.codFeePaise ? [["Cash on delivery fee", formatPaise(t.codFeePaise)]] : []),
    [totalLabel, formatPaise(t.totalPaise)],
  ];
  return (
    <dl className="sum-totals">
      {rows.map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{amount}</dd>
        </div>
      ))}
    </dl>
  );
}
