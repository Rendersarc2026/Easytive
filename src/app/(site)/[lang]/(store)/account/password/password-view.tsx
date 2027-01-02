"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useShopText } from "@/components/shop/ShopText";
import { rich } from "@/i18n/rich";
import { enter } from "@/lib/shop-client";
import { Field, PasswordField, ShopForm } from "../form";

// The emailed link is /account/password#token=…, plus "&new" for a new account.
// It is read once, then taken out of the address bar and the browser's history.

type Link = { token: string; isNew: boolean } | null;
let found: Link | undefined;
let readFrom = "";

function readLink(): Link {
  const { hash } = window.location;
  // Once per link: React compares answers, and a fresh object each time looks like a change.
  const match = hash === readFrom ? null : /^#token=([A-Za-z0-9_-]{43})(&new)?$/.exec(hash);
  readFrom = hash;
  if (match) found = { token: match[1], isNew: Boolean(match[2]) };
  return (found ??= null);
}

function onHashChange(tell: () => void) {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
}

export function PasswordView() {
  const { t, to } = useShopText();
  const text = t.password;
  const router = useRouter();
  const link = useSyncExternalStore<Link | undefined>(onHashChange, readLink, () => undefined);

  useEffect(() => {
    if (link && window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [link]);

  if (link === undefined) return <p className="shop-wait">{t.loading}</p>;
  if (!link) {
    return (
      <div className="account-door">
        <h1>{text.brokenTitle}</h1>
        <p>{text.brokenText}</p>
        <Link className="btn btn-dark" href={to("/account")}>
          {text.goToSignIn}
        </Link>
      </div>
    );
  }
  return (
    <div className="account-door">
      <h1>{link.isNew ? text.finish : text.chooseNew}</h1>
      <ShopForm
        label={link.isNew ? text.create : text.save}
        busy={t.saving}
        send={async (values) => {
          await enter("/auth/password", { token: link.token, ...values });
          found = null;
          router.replace(to("/account"));
        }}
      >
        {(problems) => (
          <>
            {link.isNew && <Field name="name" label={text.yourName} required maxLength={80} autoComplete="name" problem={problems.name && t.account.nameNeeded} />}
            <PasswordField label={link.isNew ? t.form.password : text.newPassword} isNew problem={problems.password} />
          </>
        )}
      </ShopForm>
      <p className="pdp-small">
        {rich(text.expired, { a: (words) => <Link href={to("/account")}>{words}</Link> })}
      </p>
    </div>
  );
}
