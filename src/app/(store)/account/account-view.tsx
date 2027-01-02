"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api, enter, reload, setCustomer, useShop, type Customer } from "@/lib/shop-client";
import { Addresses } from "./addresses";
import { Field, PasswordField, ShopForm } from "./form";
import { OrderList, useOrders } from "./orders";

export function AccountView() {
  const { status, customer } = useShop();
  if (status === "loading") {
    return (
      <p className="shop-wait" role="status">
        Loading…
      </p>
    );
  }
  if (status === "failed") {
    return (
      <div className="shop-empty" role="alert">
        <h1>Your account didn’t load</h1>
        <p>Check your connection, then try again.</p>
        <button className="btn btn-dark" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  return customer ? <SignedIn customer={customer} /> : <SignedOut />;
}

type Mode = "sign-in" | "sign-up" | "reset";
const WORDS: Record<Mode, { title: string; lede: string }> = {
  "sign-in": { title: "Sign in", lede: "Your bag and saved products come with you." },
  "sign-up": { title: "Create an account", lede: "Enter your email address and we’ll send you a link to choose a password." },
  reset: { title: "Forgotten password", lede: "Enter your email address and we’ll send you a link to choose a new one." },
};

const emailField = (problem?: string) => (
  <Field name="email" label="Email address" type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} problem={problem && "Enter an email address, such as name@example.com."} />
);

function SignedOut() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [sentTo, setSentTo] = useState("");
  const go = (next: Mode) => {
    setMode(next);
    setSentTo("");
  };
  if (sentTo) {
    return (
      <div className="account-door" role="status">
        <h1>Check your email</h1>
        <p>
          We’ve sent a message to <strong>{sentTo}</strong>. Open the link in it to continue. It can take a minute, and may be in your spam folder.
        </p>
        <button className="text-btn" type="button" onClick={() => setSentTo("")}>
          Use a different address
        </button>
      </div>
    );
  }
  return (
    <div className="account-door">
      <h1>{WORDS[mode].title}</h1>
      <p>{WORDS[mode].lede}</p>
      {mode === "sign-in" ? (
        <ShopForm key={mode} label="Sign in" busy="Signing in…" send={(v) => enter("/auth/sign-in", v)}>
          {(problems) => (
            <>
              {emailField(problems.email)}
              <PasswordField label="Password" problem={problems.password} />
            </>
          )}
        </ShopForm>
      ) : (
        <ShopForm
          key={mode}
          label="Send the link"
          busy="Sending…"
          send={async ({ email }) => {
            await api("POST", mode === "sign-up" ? "/auth/sign-up" : "/auth/reset", { email });
            setSentTo(email.trim());
          }}
        >
          {(problems) => emailField(problems.email)}
        </ShopForm>
      )}
      <div className="account-other">
        {mode !== "sign-in" && (
          <button className="text-btn" type="button" onClick={() => go("sign-in")}>
            Sign in instead
          </button>
        )}
        {mode !== "sign-up" && (
          <button className="text-btn" type="button" onClick={() => go("sign-up")}>
            Create an account
          </button>
        )}
        {mode === "sign-in" && (
          <button className="text-btn" type="button" onClick={() => go("reset")}>
            Forgotten password?
          </button>
        )}
        {mode === "sign-in" && (
          <Link className="text-btn" href="/track">
            Track an order without an account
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
              Orders <span>{orders.page?.total}</span>
            </a>
          </li>
          <li>
            <Link href="/saved">
              Saved products <span>{saved.length}</span>
            </Link>
          </li>
          <li>
            <Link href="/bag">
              Bag <span>{cart?.count ?? 0}</span>
            </Link>
          </li>
          <li>
            <button type="button" onClick={() => enter("/auth/sign-out").catch((err: Error) => setProblem(err.message))}>
              Sign out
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
          Profile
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
            Edit name
          </button>
        )}
      </div>
      {editing ? (
        <>
          <ShopForm
            label="Save name"
            busy="Saving…"
            send={async ({ name }) => {
              const res = await api<{ customer: Customer }>("PUT", "/account", { name });
              setCustomer(res.customer);
              setNameSaved(true);
              close();
            }}
          >
            {(problems) => <Field name="name" label="Name" required maxLength={80} autoComplete="name" autoFocus defaultValue={customer.name} problem={problems.name && "Enter your name."} />}
          </ShopForm>
          <button className="text-btn" type="button" onClick={close}>
            Cancel
          </button>
        </>
      ) : (
        <dl className="account-facts">
          <div>
            <dt>Name</dt>
            <dd>{customer.name}</dd>
          </div>
          <div>
            <dt>Email address</dt>
            <dd>{customer.email}</dd>
          </div>
        </dl>
      )}
      <p role="status" className="form-saved">
        {saved && "Name saved."}
      </p>
    </section>
  );
}

/** Changed through an emailed link, the same way it was first chosen. */
function Password({ email }: { email: string }) {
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
      <h2 id="password">Password</h2>
      <p>We’ll email you a link to choose a new one. Your other devices are signed out when you do.</p>
      <button className="btn" type="button" disabled={state === "sending"} onClick={send}>
        {state === "sending" ? "Sending…" : state === "sent" ? "Send it again" : "Change password"}
      </button>
      <p role="status" className="form-saved">
        {state === "sent" && `Link sent to ${email}. It works once, for the next hour.`}
      </p>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
