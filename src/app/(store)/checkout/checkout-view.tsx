"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { TotalsList } from "@/components/shop/TotalsList";
import { formatPaise } from "@/lib/catalogue";
import { api, reload, ShopError, useShop, type Address, type Cart, type Customer, type Order, type Totals } from "@/lib/shop-client";
import { STATES } from "../../../../server/src/shared/states";
import { AddressFields } from "../account/addresses";
import { Field, ShopForm } from "../account/form";
import { loadRazorpay, pay, type Payment } from "./razorpay";

type Method = "razorpay" | "cod";
type Quote = {
  cart: Cart;
  totals: Totals;
  coupon: { code: string; problem: string | null } | null;
  pinProblem: string | null;
  methods: { razorpay: { problem: string | null }; cod: { offered: boolean; feePaise: number; problem: string | null } };
};
type Placed = { order: { id: string; key: string; number: string; status: Order["status"] }; payment: Payment | null };

const orderPage = (order: { id: string; key: string }) => `/order#id=${order.id}&key=${order.key}`;

export function CheckoutView() {
  const { status, cart, customer } = useShop();
  if (status === "failed" && !cart) {
    return (
      <div className="shop-empty" role="alert">
        <h1>Checkout didn’t load</h1>
        <p>Your bag is still saved. Check your connection, then try again.</p>
        <button className="btn btn-dark" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (!cart) {
    return (
      <p className="shop-wait" role="status">
        Loading…
      </p>
    );
  }
  if (cart.count === 0) {
    return (
      <div className="shop-empty">
        <h1>{cart.items.length ? "Everything in your bag has sold out" : "Your bag is empty"}</h1>
        <Link className="btn btn-dark" href="/shop">
          See the shop
        </Link>
      </div>
    );
  }
  // A new sign-in starts the form again, with that account's addresses.
  return <Checkout key={customer?.email ?? "guest"} cart={cart} customer={customer} />;
}

function Checkout({ cart, customer }: { cart: Cart; customer: Customer | null }) {
  const [method, setMethod] = useState<Method>("razorpay");
  const [coupon, setCoupon] = useState("");
  const [pincode, setPincode] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [problem, setProblem] = useState("");
  const [addresses, setAddresses] = useState<Address[] | null>(customer ? null : []);
  const [chosen, setChosen] = useState("");
  const [paying, setPaying] = useState<"" | "window" | "confirming">("");
  const [round, setRound] = useState(0);
  const bag = cart.items.map((i) => `${i.variantId}:${i.quantity}:${i.pricePaise}`).join();

  useEffect(() => void loadRazorpay().catch(() => {}), []);

  useEffect(() => {
    if (!customer) return;
    let here = true;
    api<{ addresses: Address[] }>("GET", "/addresses").then(
      (res) => {
        if (!here) return;
        setAddresses(res.addresses);
        setChosen(res.addresses[0]?.id ?? "");
        setPincode(res.addresses[0]?.pincode ?? "");
      },
      // They can still type one.
      () => here && setAddresses([]),
    );
    return () => {
      here = false;
    };
  }, [customer]);

  // Every amount comes from the shop. Asked again when anything that could change it does.
  useEffect(() => {
    let here = true;
    api<Quote>("POST", "/checkout/quote", { method, couponCode: coupon, pincode }).then(
      (next) => {
        if (!here) return;
        setProblem("");
        setQuote(next);
      },
      (err: Error) => here && setProblem(err.message),
    );
    return () => {
      here = false;
    };
  }, [method, coupon, pincode, bag, round]);

  const saved = addresses?.find((a) => a.id === chosen);

  const placeOrder = async (values: Record<string, string>) => {
    if (!quote) throw new ShopError("Wait for the total to load, then try again.", "no_total");
    const typed = { fullName: values.fullName, phone: values.phone, line1: values.line1, line2: values.line2, city: values.city, stateCode: values.stateCode, pincode: values.pincode };
    const address = saved ? { fullName: saved.fullName, phone: saved.phone, line1: saved.line1, line2: saved.line2, city: saved.city, stateCode: saved.stateCode, pincode: saved.pincode } : typed;
    const email = customer?.email ?? values.email;
    let placed: Placed;
    try {
      // Before the order, so that a blocked script doesn't leave one waiting.
      if (method === "razorpay") await loadRazorpay().catch((err: Error) => Promise.reject(new ShopError(err.message, "no_script")));
      placed = await api<Placed>("POST", "/checkout", {
        email,
        address,
        saveAddress: values.saveAddress === "on",
        method,
        couponCode: quote.coupon && !quote.coupon.problem ? quote.coupon.code : "",
        expectedTotalPaise: quote.totals.totalPaise,
      });
    } catch (err) {
      if (err instanceof ShopError) {
        // The bag, a price or a coupon has moved on: show what is true now.
        void reload();
        setRound((n) => n + 1);
        const fields = Object.fromEntries(Object.entries(err.fields).map(([path, message]) => [path.replace(/^address\./, ""), message]));
        // With a saved address there is no box to put the message beside.
        if (saved && Object.keys(fields).length) throw new ShopError(`${Object.values(fields)[0]} Change this address in your account, or use a new one.`, err.code);
        throw new ShopError(err.message, err.code, fields);
      }
      throw err;
    }
    const { order, payment } = placed;
    if (!payment) return window.location.assign(orderPage(order));

    setPaying("window");
    try {
      const phone = address.phone.replace(/\D/g, "").slice(-10);
      const returned = await pay(payment, { number: order.number, name: address.fullName, email, phone });
      setPaying("confirming");
      // Closed, or paid: either way the shop asks Razorpay. A payment made in another app can finish after closing.
      const step = returned
        ? api<{ order: Order }>("POST", `/orders/${order.id}/confirm`, { paymentId: returned.razorpay_payment_id, signature: returned.razorpay_signature }, order.key)
        : api<{ order: Order }>("POST", `/orders/${order.id}/check`, {}, order.key);
      const now = await step.catch((err: ShopError) => {
        // Their money may be in, so the order's own page takes over and keeps asking.
        if (returned && err.code !== "payment_not_verified") return null;
        throw err;
      });
      if (returned || now?.order.status !== "pending") {
        window.location.assign(orderPage(order));
        // Keep the page covered until the next one arrives.
        await new Promise(() => {});
      }
      throw new ShopError("The payment window was closed before a payment was made. Your bag is still here, and we’ll hold these items for a few minutes.", "closed");
    } finally {
      setPaying("");
    }
  };

  const total = quote && formatPaise(quote.totals.totalPaise);
  const methodProblem = quote?.methods[method].problem ?? null;
  return (
    <>
      <div className="shop-head">
        <h1>Checkout</h1>
      </div>
      <div className="bag checkout" inert={paying !== ""}>
        <div>
          {!customer && (
            <p className="checkout-guest">
              Have an account? <a href="/account">Sign in</a> to use a saved address, or carry on as a guest.
            </p>
          )}
          <ShopForm label={method === "cod" ? `Place order${total ? `, ${total}` : ""}` : `Pay${total ? ` ${total}` : ""}`} busy="One moment…" send={placeOrder} disabled={!quote || Boolean(methodProblem) || Boolean(quote.pinProblem)}>
            {(problems) => (
              <>
                {!customer && (
                  <section aria-labelledby="contact">
                    <h2 id="contact">Contact</h2>
                    <Field name="email" label="Email address" type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} hint="For your order confirmation and invoice." problem={problems.email && "Enter an email address, such as name@example.com."} />
                  </section>
                )}
                <section aria-labelledby="delivery">
                  <h2 id="delivery">Delivery address</h2>
                  {addresses === null && <p role="status">Loading your addresses…</p>}
                  {addresses && addresses.length > 0 && (
                    <fieldset className="choices">
                      <legend className="sr">Choose an address</legend>
                      {[...addresses, null].map((a) => (
                        <label key={a?.id ?? "new"}>
                          <input
                            type="radio"
                            name="savedAddress"
                            value={a?.id ?? ""}
                            checked={chosen === (a?.id ?? "")}
                            onChange={() => {
                              setChosen(a?.id ?? "");
                              setPincode(a?.pincode ?? "");
                            }}
                          />
                          {a ? (
                            <span>
                              <strong>{a.fullName}</strong>, {a.line1}
                              {a.line2 && `, ${a.line2}`}, {a.city}, {STATES[a.stateCode]} {a.pincode}. +91 {a.phone}
                            </span>
                          ) : (
                            <span>Use a new address</span>
                          )}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {addresses && !saved && (
                    <>
                      <AddressFields problems={problems} onPincode={(pin) => setPincode(/^[1-9]\d{5}$/.test(pin) ? pin : "")} />
                      {customer && (
                        <label className="tick">
                          <input type="checkbox" name="saveAddress" defaultChecked /> Save this address to my account
                        </label>
                      )}
                    </>
                  )}
                  {quote?.pinProblem && (
                    <p className="form-problem" role="alert">
                      {quote.pinProblem}
                    </p>
                  )}
                </section>
                <section aria-labelledby="payment">
                  <h2 id="payment">Payment</h2>
                  {quote?.methods.cod.offered ? (
                    <fieldset className="choices">
                      <legend className="sr">Choose how to pay</legend>
                      {(["razorpay", "cod"] as const).map((m) => (
                        <label key={m}>
                          <input type="radio" name="payWith" value={m} checked={method === m} onChange={() => setMethod(m)} />
                          <span>
                            {m === "razorpay" ? "UPI, card, netbanking or wallet" : "Cash on delivery"}
                            {m === "cod" && quote.methods.cod.feePaise > 0 && ` (adds ${formatPaise(quote.methods.cod.feePaise)})`}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <p>Pay by UPI, card, netbanking or wallet. A secure Razorpay window opens next.</p>
                  )}
                  {methodProblem && (
                    <p className="form-problem" role="alert">
                      {methodProblem}
                    </p>
                  )}
                </section>
              </>
            )}
          </ShopForm>
        </div>
        <aside className="bag-sum" aria-label="Your order">
          <h2>Your order</h2>
          <ul className="sum-lines">
            {cart.items.map((i) => (
              <li key={i.variantId}>
                <span>
                  {i.quantity} × {i.name}
                  <small>{i.quantity ? i.packName : "Sold out"}</small>
                </span>
                <span>{formatPaise(i.quantity * i.pricePaise)}</span>
              </li>
            ))}
          </ul>
          <Link className="text-btn" href="/bag">
            Change your bag
          </Link>
          <Coupon applied={quote?.coupon ?? null} apply={setCoupon} />
          {quote ? <TotalsList totals={quote.totals} /> : !problem && <p role="status">Working out the total…</p>}
          {problem && (
            <div role="alert">
              <p className="form-problem">{problem}</p>
              <button className="text-btn" type="button" onClick={() => setRound((n) => n + 1)}>
                Try again
              </button>
            </div>
          )}
          <p className="pdp-small">Prices include all taxes.</p>
        </aside>
      </div>
      {paying === "confirming" && (
        <div className="checkout-wait" role="status">
          <p>Checking your payment. Please keep this page open.</p>
        </div>
      )}
    </>
  );
}

function Coupon({ applied, apply }: { applied: Quote["coupon"]; apply: (code: string) => void }) {
  const box = useRef<HTMLInputElement>(null);
  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    apply(box.current?.value.replace(/\s/g, "").toUpperCase().slice(0, 40) ?? "");
  };
  if (applied && !applied.problem) {
    return (
      <p className="coupon-on" role="status">
        Coupon <strong>{applied.code}</strong> is on.{" "}
        <button className="text-btn" type="button" onClick={() => apply("")}>
          Remove
        </button>
      </p>
    );
  }
  return (
    <form className="coupon" onSubmit={onSubmit}>
      <label htmlFor="coupon">Coupon code</label>
      <div>
        <input id="coupon" ref={box} maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby={applied ? "coupon-problem" : undefined} aria-invalid={applied ? true : undefined} />
        <button className="btn" type="submit">
          Apply
        </button>
      </div>
      <p className="form-problem" id="coupon-problem" role="status">
        {applied?.problem}
      </p>
    </form>
  );
}
