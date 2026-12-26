"use client";

import { useState } from "react";
import { api, enter, reload, setCustomer, useShop, type Customer } from "@/lib/shop-client";
import { Addresses } from "./addresses";
import { Field, PasswordField, ShopForm } from "./form";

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
      </div>
    </div>
  );
}

function SignedIn({ customer }: { customer: Customer }) {
  const [saved, setNameSaved] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <div className="account">
      <div className="shop-head">
        <h1>Your account</h1>
        <p>
          Signed in as {customer.email}.{" "}
          <button className="text-btn" type="button" onClick={() => enter("/auth/sign-out").catch((err: Error) => setProblem(err.message))}>
            Sign out
          </button>
        </p>
        {problem && (
          <p className="form-problem" role="alert">
            {problem}
          </p>
        )}
      </div>
      <Addresses />
      <section aria-labelledby="your-name">
        <h2 id="your-name">Your name</h2>
        <ShopForm
          label="Save name"
          busy="Saving…"
          send={async ({ name }) => {
            setNameSaved(false);
            const res = await api<{ customer: Customer }>("PUT", "/account", { name });
            setCustomer(res.customer);
            setNameSaved(true);
          }}
        >
          {(problems) => <Field name="name" label="Name" required maxLength={80} autoComplete="name" defaultValue={customer.name} problem={problems.name && "Enter your name."} />}
        </ShopForm>
        <p role="status" className="form-saved">
          {saved && "Name saved."}
        </p>
      </section>
    </div>
  );
}
