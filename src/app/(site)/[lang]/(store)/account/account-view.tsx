"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useShopText } from "@/components/shop/ShopText";
import type { Dict } from "@/i18n";
import { fill } from "@/i18n/fill";
import { rich } from "@/i18n/rich";
import { api, enter, reload, setCustomer, useShop, type Customer } from "@/lib/shop-client";
import { Addresses } from "./addresses";
import { Field, PasswordField, ShopForm } from "./form";
import { OrderList, useOrders } from "./orders";

export function AccountView() {
  const { t } = useShopText();
  const { status, customer } = useShop();
  if (status === "loading") {
    return (
      <p className="shop-wait" role="status">
        {t.loading}
      </p>
    );
  }
  if (status === "failed") {
    return (
      <div className="shop-empty" role="alert">
        <h1>{t.account.failedTitle}</h1>
        <p>{t.account.failedText}</p>
        <button className="btn btn-dark" type="button" onClick={() => void reload()}>
          {t.tryAgain}
        </button>
      </div>
    );
  }
  return customer ? <SignedIn customer={customer} /> : <SignedOut />;
}

type Mode = "sign-in" | "sign-up" | "reset";
const WORDS = { "sign-in": "signIn", "sign-up": "signUp", reset: "reset" } as const;

const emailField = (text: Dict["shop"]["form"], problem?: string) => (
  <Field name="email" label={text.email} type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} problem={problem && text.emailWrong} />
);

function SignedOut() {
  const { t, to } = useShopText();
  const text = t.account;
  const [mode, setMode] = useState<Mode>("sign-in");
  const [sentTo, setSentTo] = useState("");
  const go = (next: Mode) => {
    setMode(next);
    setSentTo("");
  };
  if (sentTo) {
    return (
      <div className="account-door" role="status">
        <h1>{text.checkEmail}</h1>
        <p>{rich(text.sentTo, { b: <strong>{sentTo}</strong> })}</p>
        <button className="text-btn" type="button" onClick={() => setSentTo("")}>
          {text.otherAddress}
        </button>
      </div>
    );
  }
  return (
    <div className="account-door">
      <h1>{text[WORDS[mode]].title}</h1>
      <p>{text[WORDS[mode]].lede}</p>
      {mode === "sign-in" ? (
        <ShopForm key={mode} label={t.signIn} busy={text.signingIn} send={(v) => enter("/auth/sign-in", v)}>
          {(problems) => (
            <>
              {emailField(t.form, problems.email)}
              <PasswordField label={t.form.password} problem={problems.password} />
            </>
          )}
        </ShopForm>
      ) : (
        <ShopForm
          key={mode}
          label={text.sendLink}
          busy={t.sending}
          send={async ({ email }) => {
            await api("POST", mode === "sign-up" ? "/auth/sign-up" : "/auth/reset", { email });
            setSentTo(email.trim());
          }}
        >
          {(problems) => emailField(t.form, problems.email)}
        </ShopForm>
      )}
      <div className="account-other">
        {mode !== "sign-in" && (
          <button className="text-btn" type="button" onClick={() => go("sign-in")}>
            {text.signInInstead}
          </button>
        )}
        {mode !== "sign-up" && (
          <button className="text-btn" type="button" onClick={() => go("sign-up")}>
            {text.signUp.title}
          </button>
        )}
        {mode === "sign-in" && (
          <button className="text-btn" type="button" onClick={() => go("reset")}>
            {text.forgotten}
          </button>
        )}
        {mode === "sign-in" && (
          <Link className="text-btn" href={to("/track")}>
            {text.track}
          </Link>
        )}
      </div>
    </div>
  );
}

/** One or two letters for the round badge: "Asha Menon" gives AM. */
const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].map((w) => [...w][0] ?? "").join("").toLocaleUpperCase("en-IN");
};

function SignedIn({ customer }: { customer: Customer }) {
  const { t, to } = useShopText();
  const text = t.account;
  const { saved, cart } = useShop();
  const orders = useOrders();
  const [problem, setProblem] = useState("");
  return (
    <div className="account">
      <aside className="account-who">
        <span className="account-badge" aria-hidden="true">
          {initials(customer.name)}
        </span>
        <div>
          <h1>{customer.name}</h1>
          <p>{customer.email}</p>
        </div>
        <ul>
          <li>
            <a href="#orders">
              {text.orders} <span>{orders.page?.total}</span>
            </a>
          </li>
          <li>
            <Link href={to("/saved")}>
              {text.savedProducts} <span>{saved.length}</span>
            </Link>
          </li>
          <li>
            <Link href={to("/bag")}>
              {t.bag.short} <span>{cart?.count ?? 0}</span>
            </Link>
          </li>
          <li>
            <button type="button" onClick={() => enter("/auth/sign-out").catch((err: Error) => setProblem(err.message))}>
              {text.signOut}
            </button>
          </li>
        </ul>
        {problem && (
          <p className="form-problem" role="alert">
            {problem}
          </p>
        )}
      </aside>
      <div>
        <OrderList {...orders} />
        <Profile customer={customer} />
        <Password email={customer.email} />
        <Addresses />
      </div>
    </div>
  );
}

function Profile({ customer }: { customer: Customer }) {
  const { t } = useShopText();
  const text = t.account;
  const [editing, setEditing] = useState(false);
  const [saved, setNameSaved] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const close = () => {
    setEditing(false);
    title.current?.focus();
  };
  return (
    <section aria-labelledby="profile">
      <div className="account-title">
        <h2 id="profile" ref={title} tabIndex={-1}>
          {text.profile}
        </h2>
        {!editing && (
          <button
            className="text-btn"
            type="button"
            onClick={() => {
              setNameSaved(false);
              setEditing(true);
            }}
          >
            {text.editName}
          </button>
        )}
      </div>
      {editing ? (
        <>
          <ShopForm
            label={text.saveName}
            busy={t.saving}
            send={async ({ name }) => {
              const res = await api<{ customer: Customer }>("PUT", "/account", { name });
              setCustomer(res.customer);
              setNameSaved(true);
              close();
            }}
          >
            {(problems) => <Field name="name" label={text.name} required maxLength={80} autoComplete="name" autoFocus defaultValue={customer.name} problem={problems.name && text.nameNeeded} />}
          </ShopForm>
          <button className="text-btn" type="button" onClick={close}>
            {t.cancel}
          </button>
        </>
      ) : (
        <dl className="account-facts">
          <div>
            <dt>{text.name}</dt>
            <dd>{customer.name}</dd>
          </div>
          <div>
            <dt>{t.form.email}</dt>
            <dd>{customer.email}</dd>
          </div>
        </dl>
      )}
      <p role="status" className="form-saved">
        {saved && text.nameSaved}
      </p>
    </section>
  );
}

/** Changed through an emailed link, the same way it was first chosen. */
function Password({ email }: { email: string }) {
  const { t } = useShopText();
  const text = t.account;
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState("");
  const send = async () => {
    setState("sending");
    setProblem("");
    try {
      await api("POST", "/auth/reset", { email });
      setState("sent");
    } catch (err) {
      setProblem((err as Error).message);
      setState("idle");
    }
  };
  return (
    <section aria-labelledby="password">
      <h2 id="password">{t.form.password}</h2>
      <p>{text.passwordText}</p>
      <button className="btn" type="button" disabled={state === "sending"} onClick={send}>
        {state === "sending" ? t.sending : state === "sent" ? text.sendAgain : text.changePassword}
      </button>
      <p role="status" className="form-saved">
        {state === "sent" && fill(text.linkSent, { email })}
      </p>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
