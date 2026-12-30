"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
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
  const router = useRouter();
  const link = useSyncExternalStore<Link | undefined>(onHashChange, readLink, () => undefined);

  useEffect(() => {
    if (link && window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [link]);

  if (link === undefined) return <p className="shop-wait">Loading…</p>;
  if (!link) {
    return (
      <div className="account-door">
        <h1>This link isn’t complete</h1>
        <p>Open the link from your email again, or ask for a new one.</p>
        <Link className="btn btn-dark" href="/account">
          Go to sign in
        </Link>
      </div>
    );
  }
  return (
    <div className="account-door">
      <h1>{link.isNew ? "Finish your account" : "Choose a new password"}</h1>
      <ShopForm
        label={link.isNew ? "Create account" : "Save password"}
        busy="Saving…"
        send={async (values) => {
          await enter("/auth/password", { token: link.token, ...values });
          found = null;
          router.replace("/account");
        }}
      >
        {(problems) => (
          <>
            {link.isNew && <Field name="name" label="Your name" required maxLength={80} autoComplete="name" problem={problems.name && "Enter your name."} />}
            <PasswordField label={link.isNew ? "Password" : "New password"} isNew problem={problems.password} />
          </>
        )}
      </ShopForm>
      <p className="pdp-small">
        Link expired? <Link href="/account">Ask for a new one</Link>.
      </p>
    </div>
  );
}
