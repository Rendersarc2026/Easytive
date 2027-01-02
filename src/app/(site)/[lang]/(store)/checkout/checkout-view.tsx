"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { useShopText } from "@/components/shop/ShopText";
import { TotalsList } from "@/components/shop/TotalsList";
import { fill } from "@/i18n/fill";
import { rich } from "@/i18n/rich";
import { formatPaise } from "@/lib/catalogue";
import { api, inPageLanguage, reload, ShopError, useShop, type Address, type Cart, type Customer, type Order, type Totals } from "@/lib/shop-client";
import { STATES } from "../../../../../../server/src/shared/states";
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

/** For good: a page brought back by the Back button would still be waiting for a payment that is done. */
function leaveFor(order: { id: string; key: string }, to: (path: string) => string): Promise<never> {
  window.addEventListener("pageshow", (e) => e.persisted && window.location.reload());
  // A full load on purpose: it leaves behind the looser security policy that Razorpay needs here.
  window.location.assign(to(`/order#id=${order.id}&key=${order.key}`));
  // Keeps the page as it is until the next one arrives.
  return new Promise<never>(() => {});
}

/** The last order sent, while no answer has come. It may have gone through. */
let unanswered: { json: string; requestId: string } | null = null;

const newRequestId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Sends an order. The same one sent again keeps its number, so the shop answers with the first instead of making two. */
async function sendOrder(order: object): Promise<Placed> {
  const json = JSON.stringify(order);
  unanswered = { json, requestId: unanswered?.json === json ? unanswered.requestId : newRequestId() };
  return resend();
}
async function resend(): Promise<Placed> {
  const { json, requestId } = unanswered!;
  const placed = await api<Placed>("POST", "/checkout", { ...JSON.parse(json), requestId }).catch((err: ShopError) => {
    // Only a real answer settles it.
    if (err.code !== "offline" && err.code !== "unknown") unanswered = null;
    throw err;
  });
  unanswered = null;
  return placed;
}

export function CheckoutView() {
  const { t, to } = useShopText();
  const text = t.checkout;
  const { status, cart, customer } = useShop();
  if (status === "failed" && !cart) {
    return (
      <div className="shop-empty" role="alert">
        <h1>{text.failedTitle}</h1>
        <p>{text.failedText}</p>
        <button className="btn btn-dark" type="button" onClick={() => void reload()}>
          {t.tryAgain}
        </button>
      </div>
    );
  }
  if (!cart) {
    return (
      <p className="shop-wait" role="status">
        {t.loading}
      </p>
    );
  }
  if (cart.count === 0) {
    if (unanswered) return <Unanswered />;
    return (
      <div className="shop-empty">
        <h1>{cart.items.length ? text.allSoldOut : text.empty}</h1>
        <Link className="btn btn-dark" href={to("/shop")}>
          {t.seeShop}
        </Link>
      </div>
    );
  }
  // A new sign-in starts the form again, with that account's addresses.
  return <Checkout key={customer?.email ?? "guest"} cart={cart} customer={customer} />;
}

/** Shown when the bag emptied while the answer to an order got lost, which means it went through. */
function Unanswered() {
  const { t, to } = useShopText();
  const text = t.checkout;
  const [state, setState] = useState<{ asking: boolean; problem: string }>({ asking: false, problem: "" });
  const ask = async () => {
    setState({ asking: true, problem: "" });
    try {
      await leaveFor((await resend()).order, to);
    } catch (err) {
      setState({ asking: false, problem: (err as Error).message });
    }
  };
  return (
    <div className="shop-empty">
      <h1>{text.lostTitle}</h1>
      <p>{text.lostText}</p>
      <button className="btn btn-dark" type="button" disabled={state.asking} onClick={ask}>
        {state.asking ? text.checking : text.checkOrder}
      </button>
      {state.problem && (
        <p className="form-problem" role="alert">
          {state.problem}
        </p>
      )}
    </div>
  );
}

function Checkout({ cart, customer }: { cart: Cart; customer: Customer | null }) {
  const { t, to } = useShopText();
  const text = t.checkout;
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

  // Once for each account: reloading the bag must not change an address already chosen.
  const account = customer?.email;
  useEffect(() => {
    if (!account) return;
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
  }, [account]);

  // Every amount comes from the shop. Asked again when anything that could change it does.
  useEffect(() => {
    let here = true;
    api<Quote>("POST", "/checkout/quote", { method, couponCode: coupon, pincode }).then(
      (next) => {
        if (!here) return;
        setProblem("");
        setQuote(next);
        // Switched off since it was chosen.
        if (!next.methods.cod.offered) setMethod("razorpay");
      },
      (err: Error) => here && setProblem(err.message),
    );
    return () => {
      here = false;
    };
  }, [method, coupon, pincode, bag, round]);

  const saved = addresses?.find((a) => a.id === chosen);

  const placeOrder = async (values: Record<string, string>) => {
    if (!quote) throw new ShopError(text.waitForTotal, "no_total");
    const typed = { fullName: values.fullName, phone: values.phone, line1: values.line1, line2: values.line2, city: values.city, stateCode: values.stateCode, pincode: values.pincode };
    const address = saved ? { fullName: saved.fullName, phone: saved.phone, line1: saved.line1, line2: saved.line2, city: saved.city, stateCode: saved.stateCode, pincode: saved.pincode } : typed;
    const email = customer?.email ?? values.email;
    let placed: Placed;
    try {
      // Before the order, so that a blocked script doesn't leave one waiting.
      if (method === "razorpay") await loadRazorpay().catch((err: Error) => Promise.reject(new ShopError(err.message, "no_script")));
      placed = await sendOrder({
        email,
        address,
        saveAddress: values.saveAddress === "on",
        method,
        couponCode: quote.coupon && !quote.coupon.problem ? quote.coupon.code : "",
        expectedTotalPaise: quote.totals.totalPaise,
        expectedCount: quote.cart.count,
      });
    } catch (err) {
      if (err instanceof ShopError) {
        // The bag, a price or a coupon has moved on: show what is true now.
        void reload();
        setRound((n) => n + 1);
        const fields = Object.fromEntries(Object.entries(err.fields).map(([path, message]) => [path.replace(/^address\./, ""), message]));
        // With a saved address there is no box to put the message beside.
        if (saved && Object.keys(fields).length) throw new ShopError(fill(text.savedAddressWrong, { problem: Object.values(fields)[0] }), err.code);
        throw new ShopError(err.message, err.code, fields);
      }
      throw err;
    }
    const { order, payment } = placed;
    if (!payment) return leaveFor(order, to);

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
        await leaveFor(order, to);
      }
      throw new ShopError(text.closed, "closed");
    } finally {
      setPaying("");
    }
  };

  const total = quote && formatPaise(quote.totals.totalPaise);
  // These come inside an answer, not as an error, so api() hasn't translated them.
  const inWords = (message: string | null | undefined) => (message ? inPageLanguage(message) : null);
  const methodProblem = inWords(quote?.methods[method].problem);
  return (
    <>
      <div className="shop-head">
        <h1>{text.title}</h1>
      </div>
      <div className="bag checkout" inert={paying !== ""}>
        <div>
          {!customer && (
            <p className="checkout-guest">
              {rich(text.guest, { a: (words) => <a href={to("/account")}>{words}</a> })}
            </p>
          )}
          <ShopForm label={method === "cod" ? (total ? fill(text.placeOrderFor, { price: total }) : text.placeOrder) : total ? fill(text.payAmount, { price: total }) : text.pay} busy={text.oneMoment} send={placeOrder} disabled={!quote || Boolean(problem) || Boolean(methodProblem) || Boolean(quote.pinProblem)}>
            {(problems) => (
              <>
                {!customer && (
                  <section aria-labelledby="contact">
                    <h2 id="contact">{text.contact}</h2>
                    <Field name="email" label={t.form.email} type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} hint={text.emailHint} problem={problems.email && t.form.emailWrong} />
                  </section>
                )}
                <section aria-labelledby="delivery">
                  <h2 id="delivery">{text.delivery}</h2>
                  {addresses === null && <p role="status">{text.loadingAddresses}</p>}
                  {addresses && addresses.length > 0 && (
                    <fieldset className="choices">
                      <legend className="sr">{text.chooseAddress}</legend>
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
                            <span dir="ltr">
                              <strong>{a.fullName}</strong>, {a.line1}
                              {a.line2 && `, ${a.line2}`}, {a.city}, {STATES[a.stateCode]} {a.pincode}. +91 {a.phone}
                            </span>
                          ) : (
                            <span>{text.newAddress}</span>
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
                          <input type="checkbox" name="saveAddress" defaultChecked /> {text.saveAddress}
                        </label>
                      )}
                    </>
                  )}
                  {quote?.pinProblem && (
                    <p className="form-problem" role="alert">
                      {inWords(quote.pinProblem)}
                    </p>
                  )}
                </section>
                <section aria-labelledby="payment">
                  <h2 id="payment">{text.payment}</h2>
                  {quote?.methods.cod.offered ? (
                    <fieldset className="choices">
                      <legend className="sr">{text.choosePayment}</legend>
                      {(["razorpay", "cod"] as const).map((m) => (
                        <label key={m}>
                          <input type="radio" name="payWith" value={m} checked={method === m} onChange={() => setMethod(m)} />
                          <span>
                            {m === "razorpay" ? text.online : text.cod}
                            {m === "cod" && quote.methods.cod.feePaise > 0 && ` ${fill(text.codFee, { price: formatPaise(quote.methods.cod.feePaise) })}`}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <p>{text.onlineOnly}</p>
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
        <aside className="bag-sum" aria-label={text.yourOrder}>
          <h2>{text.yourOrder}</h2>
          <ul className="sum-lines">
            {cart.items.map((i) => (
              <li key={i.variantId}>
                <span>
                  {i.quantity} × {i.name}
                  <small>
                    <bdi>{i.quantity ? i.packName : t.card.stock.sold_out}</bdi>
                  </small>
                </span>
                <span>{formatPaise(i.quantity * i.pricePaise)}</span>
              </li>
            ))}
          </ul>
          <Link className="text-btn" href={to("/bag")}>
            {text.changeBag}
          </Link>
          <Coupon applied={quote?.coupon ? { ...quote.coupon, problem: inWords(quote.coupon.problem) } : null} apply={setCoupon} />
          {quote ? <TotalsList totals={quote.totals} /> : !problem && <p role="status">{text.working}</p>}
          {problem && (
            <div role="alert">
              <p className="form-problem">{problem}</p>
              <button className="text-btn" type="button" onClick={() => setRound((n) => n + 1)}>
                {t.tryAgain}
              </button>
            </div>
          )}
          <p className="pdp-small">{t.bag.taxes}</p>
        </aside>
      </div>
      {paying === "confirming" && (
        <div className="checkout-wait" role="status">
          <p>{text.confirming}</p>
        </div>
      )}
    </>
  );
}

function Coupon({ applied, apply }: { applied: Quote["coupon"]; apply: (code: string) => void }) {
  const { t } = useShopText();
  const text = t.checkout;
  const box = useRef<HTMLInputElement>(null);
  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    apply(box.current?.value.replace(/\s/g, "").toUpperCase().slice(0, 40) ?? "");
  };
  if (applied && !applied.problem) {
    return (
      <p className="coupon-on" role="status">
        {rich(text.couponOn, { b: <strong>{applied.code}</strong> })}{" "}
        <button className="text-btn" type="button" onClick={() => apply("")}>
          {t.remove}
        </button>
      </p>
    );
  }
  return (
    <form className="coupon" onSubmit={onSubmit}>
      <label htmlFor="coupon">{text.coupon}</label>
      <div>
        <input id="coupon" ref={box} maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby={applied ? "coupon-problem" : undefined} aria-invalid={applied ? true : undefined} />
        <button className="btn" type="submit">
          {text.apply}
        </button>
      </div>
      <p className="form-problem" id="coupon-problem" role="status">
        {applied?.problem}
      </p>
    </form>
  );
}
