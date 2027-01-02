"use client";

import Link from "next/link";
import { useState } from "react";
import { useShopText } from "@/components/shop/ShopText";
import { rich } from "@/i18n/rich";
import { api } from "@/lib/shop-client";
import { Field, ShopForm } from "../account/form";

/** Emails the order's private link again. The page never says whether there is such an order. */
export function TrackView() {
  const { t, to } = useShopText();
  const [sentTo, setSentTo] = useState("");
  if (sentTo) {
    return (
      <div className="account-door" role="status">
        <h1>{t.account.checkEmail}</h1>
        <p>{rich(t.track.sentTo, { b: <strong>{sentTo}</strong> })}</p>
        <button className="text-btn" type="button" onClick={() => setSentTo("")}>
          {t.tryAgain}
        </button>
      </div>
    );
  }
  return (
    <div className="account-door">
      <h1>{t.track.title}</h1>
      <p>{t.track.lede}</p>
      <ShopForm
        label={t.account.sendLink}
        busy={t.sending}
        send={async ({ number, email }) => {
          // Copied from an Arabic page, the number brings invisible marks with it (src/i18n/fill.ts).
          await api("POST", "/orders/find", { number: number.replace(/[\u2066-\u2069]/g, ""), email });
          setSentTo(email.trim());
        }}
      >
        {(problems) => (
          <>
            <Field name="number" label={t.track.number} required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} hint={t.track.numberHint} problem={problems.number} />
            <Field name="email" label={t.form.email} type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} problem={problems.email && t.form.emailWrong} />
          </>
        )}
      </ShopForm>
      <div className="account-other">
        <Link className="text-btn" href={to("/account")}>
          {t.track.signIn}
        </Link>
      </div>
    </div>
  );
}
