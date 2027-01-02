"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/shop-client";
import { Field, ShopForm } from "../account/form";

/** Emails the order's private link again. The page never says whether there is such an order. */
export function TrackView() {
  const [sentTo, setSentTo] = useState("");
  if (sentTo) {
    return (
      <div className="account-door" role="status">
        <h1>Check your email</h1>
        <p>
          If that order was placed with <strong>{sentTo}</strong>, we’re sending its link there now. It can take a few minutes, and may be in your spam folder.
        </p>
        <button className="text-btn" type="button" onClick={() => setSentTo("")}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className="account-door">
      <h1>Track my order</h1>
      <p>Enter your order number and the email address you ordered with. We’ll email you a link that shows where your order is.</p>
      <ShopForm
        label="Send the link"
        busy="Sending…"
        send={async ({ number, email }) => {
          await api("POST", "/orders/find", { number, email });
          setSentTo(email.trim());
        }}
      >
        {(problems) => (
          <>
            <Field name="number" label="Order number" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} hint="It looks like ET10001." problem={problems.number} />
            <Field name="email" label="Email address" type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} problem={problems.email && "Enter an email address, such as name@example.com."} />
          </>
        )}
      </ShopForm>
      <div className="account-other">
        <Link className="text-btn" href="/account">
          Sign in to see all your orders
        </Link>
      </div>
    </div>
  );
}
