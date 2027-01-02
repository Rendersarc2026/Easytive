import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrder } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { STATES } from "../../../../../../server/src/shared/states";
import { RowActions, RowButton } from "../../row-action";
import { sendAgain } from "../actions";
import { eventLabel, messageLabel, messageState, paymentLabel, STATUSES, when } from "../labels";
import { PaidBackForm, RefundForm, Steps } from "./steps";

export const metadata: Metadata = { title: "Order" };

const PAYMENTS: Record<string, string> = { created: "Not paid", captured: "Received", refund_due: "To refund", refunded: "Refunded", refund_failed: "Refund sent back by the bank", paid_back: "Paid back by hand" };

export default async function OrderAdminPage({ params }: PageProps<"/admin/orders/[id]">) {
  const user = await requireUser();
  const isOwner = user.access === "owner";
  if (!SHOP_ENABLED) notFound();
  const order = await getOrder((await params).id);
  if (!order) notFound();
  const { address: a, totals: t } = order;
  const refunds = order.payments.filter((p) => p.status === "refund_due");
  const failed = order.payments.filter((p) => p.status === "refund_failed");
  const state = { ...order, refundDue: refunds.length + failed.length > 0 || order.paymentStatus === "refund_due" };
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
            {when.format(new Date(order.createdAt))}. {STATUSES[order.status]}. {paymentLabel(state)}.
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
          <p>
            <strong>This customer is owed a refund.</strong> The history below says why.
          </p>
          {isOwner && <RefundForm id={order.id} paise={refunds.reduce((sum, p) => sum + p.amountPaise, 0)} />}
        </div>
      )}
      {failed.length > 0 && (
        <div className="pa-alert">
          <p>
            <strong>The bank sent this customer’s refund back.</strong> Look up {failed.map((p) => p.refundId).join(", ")} in your Razorpay dashboard. Send the money from there, or by bank transfer or UPI, then mark it here.
          </p>
          {isOwner && <PaidBackForm id={order.id} status={order.status} paise={failed.reduce((sum, p) => sum + p.amountPaise, 0)} />}
        </div>
      )}
      <div className="a-cards">
        {order.status !== "pending" && order.status !== "expired" && <Steps order={order} isOwner={isOwner} />}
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
                    <td data-label="Item">
                      {i.name}, {i.packName}
                    </td>
                    <td data-label="SKU">{order.skus[i.variantId]}</td>
                    <td data-label="Price" className="pa-num">{formatPaise(i.unitPricePaise)}</td>
                    <td data-label="Quantity">{i.quantity}</td>
                    <td data-label="Amount" className="pa-num">{formatPaise(i.quantity * i.unitPricePaise)}</td>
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
            {order.courier && (
              <div>
                <dt>Courier</dt>
                <dd>
                  {order.courier}
                  {order.trackingNumber && (
                    <>
                      <br />
                      {order.trackingNumber}
                    </>
                  )}
                </dd>
              </div>
            )}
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
                      <td data-label="Status">
                        {PAYMENTS[p.status] ?? p.status}
                        {p.refundId && ` (${p.refundId})`}
                      </td>
                      <td data-label="Amount" className="pa-num">{formatPaise(p.amountPaise)}</td>
                      <td data-label="Method">{p.method || "-"}</td>
                      <td data-label="Razorpay payment">{p.providerPaymentId ?? "-"}</td>
                      <td data-label="Razorpay order">{p.providerOrderId ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {order.messages.length > 0 && (
          <div className="a-card">
            <h2>Emails to the customer</h2>
            <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Emails to the customer">
              <table className="pa-table">
                <thead>
                  <tr>
                    <th scope="col">About</th>
                    <th scope="col">State</th>
                    {isOwner && <th scope="col">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {order.messages.map((m) => (
                    <tr key={m.id}>
                      <td data-label="About">{messageLabel(m.kind)}</td>
                      <td data-label="State">{messageState(m)}</td>
                      {isOwner && (
                        <td>
                          {m.canResend && (
                            <RowActions>
                              <RowButton icon="send" label="Send again" of={messageLabel(m.kind)} action={sendAgain} fields={{ id: order.id, messageId: m.id }} confirm={{ title: "Send this email again?", message: "The customer gets it once more, with the order as it is now.", mild: true }} />
                            </RowActions>
                          )}
                        </td>
                      )}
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
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {order.events.map((e) => (
                  <tr key={e.id}>
                    <td data-label="When">{when.format(new Date(e.createdAt))}</td>
                    <td data-label="What happened">{eventLabel(e)}</td>
                    <td data-label="By">{e.by ?? "-"}</td>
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
