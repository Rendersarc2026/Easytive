"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { TotalsList } from "@/components/shop/TotalsList";
import { useShopText } from "@/components/shop/ShopText";
import { fill } from "@/i18n/fill";
import { formatPaise } from "@/lib/catalogue";
import { api, send, useShop, type Order } from "@/lib/shop-client";
import { STATES } from "../../../../../../server/src/shared/states";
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
  if (link === null) return <Waiting />;
  const found = LINK.exec(link);
  return found ? <Found key={link} id={found[1]} orderKey={found[2]} /> : <Missing />;
}

const Waiting = () => (
  <p className="shop-wait" role="status">
    {useShopText().t.order.loading}
  </p>
);

function Missing({ problem }: { problem?: string }) {
  const { t, to } = useShopText();
  return (
    <div className="shop-empty" role="alert">
      <h1>{t.order.missingTitle}</h1>
      <p>{problem ?? t.order.missingText}</p>
      <Link className="btn btn-dark" href={to("/track")}>
        {t.order.newLink}
      </Link>
      <Link className="text-btn" href={to("/account")}>
        {t.signIn}
      </Link>
    </div>
  );
}

function Found({ id, orderKey }: { id: string; orderKey?: string }) {
  const { t, to } = useShopText();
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
  if (!order) return <Waiting />;
  return (
    <>
      <div className="shop-head" role="status">
        <Heading order={order} waiting={waiting} />
      </div>
      <div className="bag">
        <section aria-labelledby="items">
          <h2 id="items" className="order-title">
            {fill(t.order.number, { number: order.number })}
          </h2>
          <ul className="sum-lines">
            {order.items.map((i) => (
              <li key={i.variantId}>
                <span>
                  {i.quantity} × {i.name}
                  <small>
                    <bdi>{i.packName}</bdi>
                  </small>
                </span>
                <span>{formatPaise(i.quantity * i.unitPricePaise)}</span>
              </li>
            ))}
          </ul>
          <TotalsList totals={order.totals} label={order.paymentStatus === "paid" ? "paid" : order.method === "cod" && order.paymentStatus === "unpaid" && order.status !== "cancelled" ? "toPay" : "total"} />
          <Requests order={order} orderKey={orderKey} onChange={setOrder} />
        </section>
        <aside className="bag-sum">
          <h2>{t.order.deliveryTo}</h2>
          <address dir="ltr">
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
            <Link className="text-btn" href={to("/account")}>
              {t.order.allOrders}
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

function Heading({ order: o, waiting }: { order: Order; waiting: boolean }) {
  const { t, to } = useShopText();
  const text = t.order;
  const say = (title: string, words: string, link?: string) => (
    <>
      <h1>{title}</h1>
      <p>{words}</p>
      {link && (
        <Link className="btn btn-dark" href={to("/bag")}>
          {link}
        </Link>
      )}
    </>
  );
  const { number } = o;
  const isCash = o.method === "cod";
  const sentences = (...words: (string | false)[]) => words.filter(Boolean).join(" ");

  if (o.status === "confirmed") return say(fill(text.thanks, { name: o.address.fullName.split(/\s+/)[0] }), sentences(isCash ? text.confirmedCash : text.confirmed, fill(text.sentDetails, { email: o.email })));
  if (o.status === "packed") return say(text.packed, text.packedText);
  if (o.status === "shipped") return say(text.shipped, sentences(fill(text.courier, { courier: o.courier }), o.trackingNumber !== "" && fill(text.tracking, { number: o.trackingNumber }), isCash && text.amountReady));
  if (o.status === "delivered") return say(text.delivered, fill(text.deliveredText, { number }));
  if (o.status === "returned") {
    if (o.paymentStatus === "refunded") return say(text.returned, text.moneySent);
    return say(text.returned, o.paymentStatus === "refund_due" ? (isCash ? text.moneyComingCash : text.moneyComing) : text.nothingLeft);
  }
  if (o.paymentStatus === "refunded") return say(o.status === "cancelled" ? text.cancelled : text.refunded, text.moneySentSameWay);
  if (o.status === "cancelled") return say(text.cancelled, o.paymentStatus === "refund_due" ? fill(text.moneyComingQuote, { number }) : text.nothingToPay);
  if (o.paymentStatus === "refund_due") return say(text.willRefund, fill(text.willRefundText, { number }));
  if (o.status === "pending") return waiting ? say(text.checking, text.checkingText) : say(text.noPayment, text.noPaymentText, text.backToBag);
  return say(text.notCompleted, text.notCompletedText, text.goToBag);
}

function InvoiceButton({ order, orderKey }: { order: Order; orderKey?: string }) {
  const text = useShopText().t.order;
  const [problem, setProblem] = useState("");
  const download = async () => {
    setProblem("");
    try {
      const res = await send("GET", `/orders/${order.id}/invoice.pdf`, undefined, orderKey);
      if (!res.ok) throw new Error(text.invoiceFailed);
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
        {text.invoice}
      </button>
      {order.invoice!.isSample && <p className="pdp-small">{text.invoiceSample}</p>}
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
