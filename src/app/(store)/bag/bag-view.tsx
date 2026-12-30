"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Jar } from "@/components/shop/Jar";
import { formatPaise } from "@/lib/catalogue";
import { reload, setQuantity, useShop, type Cart, type CartItem } from "@/lib/shop-client";

export function BagView() {
  const { status, cart } = useShop();
  const title = useRef<HTMLHeadingElement>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");

  const change = async (item: CartItem, quantity: number) => {
    setProblem("");
    setBusy(true);
    try {
      const next = await setQuantity(item.variantId, quantity);
      setSaid(`${quantity ? `${item.name}: ${quantity}` : `${item.name} removed`}. Subtotal ${formatPaise(next.subtotalPaise)}.`);
      // The button that was pressed is gone, so the keyboard needs somewhere to be.
      if (!quantity) title.current?.focus();
    } catch (err) {
      setProblem((err as Error).message);
      // The usual cause is stock that has just changed: show what is true now.
      void reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="shop-head">
        <h1 ref={title} tabIndex={-1}>
          Your bag
        </h1>
      </div>
      <p className="sr" role="status">
        {said}
      </p>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
      {!cart ? (
        status === "failed" ? (
          <div className="shop-empty" role="alert">
            <h2>Your bag didn’t load</h2>
            <p>It is still saved. Check your connection, then try again.</p>
            <button className="btn btn-dark" type="button" onClick={() => void reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="shop-wait" role="status">
            Loading your bag…
          </p>
        )
      ) : cart.items.length === 0 ? (
        <div className="shop-empty">
          <h2>Nothing in it yet</h2>
          <p>What you add is kept here for next time.</p>
          <Link className="btn btn-dark" href="/shop">
            See the shop
          </Link>
        </div>
      ) : (
        <div className="bag">
          <ul className="bag-lines">
            {cart.items.map((item) => (
              <Line key={item.variantId} item={item} busy={busy} change={change} />
            ))}
          </ul>
          <Summary cart={cart} />
        </div>
      )}
    </>
  );
}

function Line({ item, busy, change }: { item: CartItem; busy: boolean; change: (item: CartItem, quantity: number) => void }) {
  const gone = item.quantity === 0;
  return (
    <li className={gone ? "gone" : undefined}>
      <div className="stage">{item.image ? <Image src={item.image.src} alt="" fill sizes="128px" /> : <Jar name={item.name} descriptor={item.descriptor} />}</div>
      <div className="bag-what">
        <h2>{item.slug ? <Link href={`/shop/${item.slug}`}>{item.name}</Link> : item.name}</h2>
        <p>{item.packName}</p>
        {gone && <p className="bag-note">Sold out. It isn’t counted in your total.</p>}
        {!gone && item.quantity < item.wanted && (
          <p className="bag-note">
            Only {item.quantity} left, so we changed this from {item.wanted}.
          </p>
        )}
        <div className="bag-actions">
          {!gone && (
            <div className="stepper" role="group" aria-label={`Quantity of ${item.name}`}>
              <button type="button" aria-label="One less" disabled={busy || item.quantity <= 1} onClick={() => change(item, item.quantity - 1)}>
                −
              </button>
              <span>{item.quantity}</span>
              <button type="button" aria-label="One more" disabled={busy || item.quantity >= item.max} onClick={() => change(item, item.quantity + 1)}>
                +
              </button>
            </div>
          )}
          <button className="text-btn" type="button" disabled={busy} onClick={() => change(item, 0)}>
            Remove<span className="sr"> {item.name}</span>
          </button>
        </div>
      </div>
      <p className="bag-price">{gone ? "" : formatPaise(item.pricePaise * item.quantity)}</p>
    </li>
  );
}

function Summary({ cart }: { cart: Cart }) {
  const { fromPaise, remainingPaise } = cart.freeDelivery;
  return (
    <section className="bag-sum" aria-label="Total">
      {cart.count > 0 && (
        <div className="bag-free">
          <label htmlFor="free-delivery">{remainingPaise > 0 ? `Add ${formatPaise(remainingPaise)} more for free delivery` : "You have free delivery"}</label>
          <progress id="free-delivery" max={fromPaise || 1} value={fromPaise ? fromPaise - remainingPaise : 1} />
        </div>
      )}
      <dl>
        <dt>Subtotal</dt>
        <dd>{formatPaise(cart.subtotalPaise)}</dd>
      </dl>
      <p className="pdp-small">Prices include all taxes.{remainingPaise > 0 && " Delivery is added at checkout."}</p>
      {cart.count > 0 && (
        // A full page load on purpose: checkout has its own security policy, which only a fresh page picks up.
        <a className="btn btn-dark buy-add" href="/checkout">
          Checkout
        </a>
      )}
    </section>
  );
}
