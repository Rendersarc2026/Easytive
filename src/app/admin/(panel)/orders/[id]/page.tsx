import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrder } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { STATES } from "../../../../../../server/src/shared/states";
import { EVENTS, paymentLabel, statusLabel, when } from "../labels";

export const metadata: Metadata = { title: "Order" };

const PAYMENTS: Record<string, string> = { created: "Not paid", captured: "Received", refund_due: "To refund" };

export default async function OrderAdminPage({ params }: PageProps<"/admin/orders/[id]">) {
  await requireUser();
  if (!SHOP_ENABLED) notFound();
  const order = await getOrder((await params).id);
  if (!order) notFound();
  const { address: a, totals: t } = order;
  const refunds = order.payments.filter((p) => p.status === "refund_due");
  const state = { ...order, refundDue: refunds.length > 0 };
  const totals = [
    ["Subtotal", t.subtotalPaise],
    ...(t.discountPaise ? [[`Discount${order.couponCode ? ` (${order.couponCode})` : ""}`, -t.discountPaise]] : []),
    ["Delivery", t.shippingPaise],
    ...(t.codFeePaise ? [["Cash on delivery fee", t.codFeePaise]] : []),
    ["Total", t.totalPaise],
  ] as [string, number][];
  return (
    <>
      <Link className="a-linkbtn" href="/admin/orders" prefetch={false}>
        All orders
      </Link>
      <header className="bp-head">
        <div>
          <h1>{order.number}</h1>
          <p className="bp-count">
            {when.format(new Date(order.createdAt))}. {statusLabel(state)}. {paymentLabel(state)}.
          </p>
        </div>
        {order.invoice && (
          <a className="a-btn small" href={`/admin/orders/${order.id}/invoice`}>
            Download invoice
          </a>
        )}
      </header>
      {refunds.length > 0 && (
        <div className="pa-alert">
          <strong>Refund {formatPaise(refunds.reduce((sum, p) => sum + p.amountPaise, 0))}.</strong> For now, do this in the Razorpay dashboard: search there for {refunds.map((p) => p.providerPaymentId).join(", ")}.
        </div>
      )}
      <div className="a-cards">
        <div className="a-card">
          <h2>Items</h2>
          <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Items">
            <table className="pa-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">SKU</th>
                  <th scope="col">Price</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((i) => (
                  <tr key={i.variantId}>
                    <td>
                      {i.name}, {i.packName}
                    </td>
                    <td>{order.skus[i.variantId]}</td>
                    <td className="pa-num">{formatPaise(i.unitPricePaise)}</td>
                    <td>{i.quantity}</td>
                    <td className="pa-num">{formatPaise(i.quantity * i.unitPricePaise)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {totals.map(([label, paise]) => (
                  <tr key={label}>
                    <th scope="row" colSpan={4}>
                      {label}
                    </th>
                    <td className="pa-num">{paise < 0 ? `−${formatPaise(-paise)}` : formatPaise(paise)}</td>
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        </div>
        <div className="a-card">
          <h2>Customer</h2>
          <dl className="pa-facts">
            <div>
              <dt>Deliver to</dt>
              <dd>
                {a.fullName}
                <br />
                {a.line1}
                {a.line2 && `, ${a.line2}`}
                <br />
                {a.city}, {STATES[a.stateCode]} {a.pincode}
              </dd>
            </div>
            <div>
              <dt>Contact</dt>
              <dd>
                <a href={`tel:+91${a.phone}`}>+91 {a.phone}</a>
                <br />
                <a href={`mailto:${order.email}`}>{order.email}</a>
              </dd>
            </div>
            {order.invoice && (
              <div>
                <dt>Invoice</dt>
                <dd>
                  {order.invoice.number}
                  {order.invoice.isSample && ", a sample. Real invoices start once the company and GST details are filled in."}
                </dd>
              </div>
            )}
          </dl>
        </div>
        {order.payments.length > 0 && (
          <div className="a-card">
            <h2>Payments</h2>
            <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Payments">
              <table className="pa-table">
                <thead>
                  <tr>
                    <th scope="col">Status</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Method</th>
                    <th scope="col">Razorpay payment</th>
                    <th scope="col">Razorpay order</th>
                  </tr>
                </thead>
                <tbody>
                  {order.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{PAYMENTS[p.status] ?? p.status}</td>
                      <td className="pa-num">{formatPaise(p.amountPaise)}</td>
                      <td>{p.method || "-"}</td>
                      <td>{p.providerPaymentId ?? "-"}</td>
                      <td>{p.providerOrderId ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="a-card">
          <h2>History</h2>
          <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="History">
            <table className="pa-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">What happened</th>
                </tr>
              </thead>
              <tbody>
                {order.events.map((e) => (
                  <tr key={e.id}>
                    <td>{when.format(new Date(e.createdAt))}</td>
                    <td>
                      {EVENTS[e.type] ?? e.type}
                      {e.detail && `: ${e.detail}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
