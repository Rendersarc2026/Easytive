"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { TotalsList } from "@/components/shop/TotalsList";
import { formatPaise } from "@/lib/catalogue";
import { api, send, useShop, type Order } from "@/lib/shop-client";
import { STATES } from "../../../../server/src/shared/states";
import { OrderAgain, Requests } from "./requests";

// The address is /order#id=…&key=…. The key opens the order, so it is taken out
// of the address at once, where other scripts and the browser's history would
// see it. It is kept with this one entry in the tab's history: a refresh and the
// Back button still work, and no other page can read it.

const LINK = /^#id=([0-9a-f-]{36})(?:&key=([A-Za-z0-9_-]{43}))?$/;

const readLink = (): string => window.location.hash || ((window.history.state as { orderLink?: string } | null)?.orderLink ?? "");
const keepLink = (orderLink: string) => window.history.replaceState({ ...window.history.state, orderLink }, "", window.location.pathname);

const onHashChange = (tell: () => void) => {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
};
const WAIT_MS = 4_000;
const TRIES = 15;

export function OrderView() {
  const link = useSyncExternalStore(onHashChange, readLink, () => null);
  useEffect(() => {
    if (link && window.location.hash) keepLink(link);
  }, [link]);
  if (link === null) return <Waiting>Loading your order…</Waiting>;
  const found = LINK.exec(link);
  return found ? <Found key={link} id={found[1]} orderKey={found[2]} /> : <Missing />;
}

const Waiting = ({ children }: { children: string }) => (
  <p className="shop-wait" role="status">
    {children}
  </p>
);

const Missing = ({ problem = "Open the link in your order email again, or ask us for a new one. If you placed the order with an account, sign in first." }: { problem?: string }) => (
  <div className="shop-empty" role="alert">
    <h1>We can’t show this order</h1>
    <p>{problem}</p>
    <Link className="btn btn-dark" href="/track">
      Get a new link
    </Link>
    <Link className="text-btn" href="/account">
      Sign in
    </Link>
  </div>
);

function Found({ id, orderKey }: { id: string; orderKey?: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const { customer } = useShop();
  const [problem, setProblem] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  const waiting = order?.status === "pending" && order.paymentStatus === "unpaid" && tries < TRIES;
  useEffect(() => {
    if (order && !waiting) return;
    let here = true;
    const look = () =>
      (order ? api<{ order: Order }>("POST", `/orders/${id}/check`, {}, orderKey) : api<{ order: Order }>("GET", `/orders/${id}`, undefined, orderKey))
        .then(
          (res) => here && setOrder(res.order),
          (err: Error & { code?: string }) => here && !order && setProblem(err.code === "not_found" ? "" : err.message),
        )
        .finally(() => here && setTries((n) => n + 1));
    const timer = setTimeout(look, order ? WAIT_MS : 0);
    return () => {
      here = false;
      clearTimeout(timer);
    };
    // `tries` moves on after each answer, which starts the next wait.
  }, [id, orderKey, order, waiting, tries]);

  if (problem !== null) return <Missing problem={problem || undefined} />;
  if (!order) return <Waiting>Loading your order…</Waiting>;
  return (
    <>
      <div className="shop-head" role="status">
        <Heading order={order} waiting={waiting} />
      </div>
      <div className="bag">
        <section aria-labelledby="items">
          <h2 id="items" className="order-title">
            Order {order.number}
          </h2>
          <ul className="sum-lines">
            {order.items.map((i) => (
              <li key={i.variantId}>
                <span>
                  {i.quantity} × {i.name}
                  <small>{i.packName}</small>
                </span>
                <span>{formatPaise(i.quantity * i.unitPricePaise)}</span>
              </li>
            ))}
          </ul>
          <TotalsList totals={order.totals} totalLabel={order.paymentStatus === "paid" ? "Total paid" : order.method === "cod" && order.paymentStatus === "unpaid" && order.status !== "cancelled" ? "To pay on delivery" : "Total"} />
          <Requests order={order} orderKey={orderKey} onChange={setOrder} />
        </section>
        <aside className="bag-sum">
          <h2>Delivery to</h2>
          <address>
            {order.address.fullName}
            <br />
            {order.address.line1}
            {order.address.line2 && `, ${order.address.line2}`}
            <br />
            {order.address.city}, {STATES[order.address.stateCode]} {order.address.pincode}
            <br />
            +91 {order.address.phone}
          </address>
          {order.invoice && order.status !== "cancelled" && <InvoiceButton order={order} orderKey={orderKey} />}
          {order.status !== "pending" && order.status !== "expired" && <OrderAgain items={order.items} />}
          {customer && (
            <Link className="text-btn" href="/account">
              All your orders
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

function Heading({ order: o, waiting }: { order: Order; waiting: boolean }) {
  if (o.status === "confirmed") {
    return (
      <>
        <h1>Thank you, {o.address.fullName.split(/\s+/)[0]}</h1>
        <p>
          Your order is confirmed. {o.method === "cod" && "Please keep the amount ready for the courier. "}We’ve sent the details to {o.email}.
        </p>
      </>
    );
  }
  if (o.status === "packed") {
    return (
      <>
        <h1>Your order is packed</h1>
        <p>It goes to the courier next.</p>
      </>
    );
  }
  if (o.status === "shipped") {
    return (
      <>
        <h1>Your order is on its way</h1>
        <p>
          Delivered by: {o.courier}.{o.trackingNumber && ` Tracking number: ${o.trackingNumber}.`}
          {o.method === "cod" && " Please keep the amount ready."}
        </p>
      </>
    );
  }
  if (o.status === "delivered") {
    return (
      <>
        <h1>Your order was delivered</h1>
        <p>If anything isn’t right, contact us and quote order {o.number}.</p>
      </>
    );
  }
  if (o.status === "returned") {
    return (
      <>
        <h1>We have your return</h1>
        <p>
          {o.paymentStatus === "refunded"
            ? "We’ve sent your money back. Banks usually take 5 to 7 working days to show it."
            : o.paymentStatus === "refund_due"
              ? `We’re sending your money back.${o.method === "cod" ? " As you paid in cash, we’ll contact you about how to send it." : ""}`
              : "There is nothing left to pay."}
        </p>
      </>
    );
  }
  if (o.paymentStatus === "refunded") {
    return (
      <>
        <h1>{o.status === "cancelled" ? "This order was cancelled" : "This payment was refunded"}</h1>
        <p>We’ve sent your money back to the way you paid. Banks usually take 5 to 7 working days to show it.</p>
      </>
    );
  }
  if (o.status === "cancelled") {
    return (
      <>
        <h1>This order was cancelled</h1>
        <p>{o.paymentStatus === "refund_due" ? `We’re sending your money back. You don’t need to do anything. Quote order ${o.number} if you contact us.` : "There is nothing to pay."}</p>
      </>
    );
  }
  if (o.paymentStatus === "refund_due") {
    return (
      <>
        <h1>We’ll refund this payment</h1>
        <p>We received your money but couldn’t complete the order, for example because the last one had just sold. You don’t need to do anything. Quote order {o.number} if you contact us.</p>
      </>
    );
  }
  if (o.status === "pending") {
    return waiting ? (
      <>
        <h1>Checking your payment</h1>
        <p>This can take a minute. You can leave this page open.</p>
      </>
    ) : (
      <>
        <h1>We haven’t seen a payment yet</h1>
        <p>If money has left your account, it will reach us shortly and we’ll email you. If not, your bag is still here.</p>
        <Link className="btn btn-dark" href="/bag">
          Back to your bag
        </Link>
      </>
    );
  }
  return (
    <>
      <h1>This order wasn’t completed</h1>
      <p>It wasn’t paid in time, so the items went back on sale.</p>
      <Link className="btn btn-dark" href="/bag">
        Go to your bag
      </Link>
    </>
  );
}

function InvoiceButton({ order, orderKey }: { order: Order; orderKey?: string }) {
  const [problem, setProblem] = useState("");
  const download = async () => {
    setProblem("");
    try {
      const res = await send("GET", `/orders/${order.id}/invoice.pdf`, undefined, orderKey);
      if (!res.ok) throw new Error("The invoice couldn’t be made. Please try again.");
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `Easytive-${order.invoice!.number.replaceAll("/", "-")}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setProblem((err as Error).message);
    }
  };
  return (
    <>
      <button className="btn" type="button" onClick={download}>
        Download invoice
      </button>
      {order.invoice!.isSample && <p className="pdp-small">Sample invoice, for testing.</p>}
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
