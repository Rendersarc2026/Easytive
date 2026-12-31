"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Tip } from "@/app/admin/tip";
import { Icon, type IconName } from "./icons";
import { StayForm, type Action, type Confirm } from "./stay-form";

// The icon buttons at the end of a row. Hovering one shows what it does.

/** `of` is the row, for screen readers: "Edit TEST10". */
type Shared = { icon: IconName; label: string; of: string };

export function RowActions({ children }: { children: ReactNode }) {
  return <div className="pa-rowactions">{children}</div>;
}

export function RowLink({ icon, label, of, href, newTab }: Shared & { href: string; newTab?: boolean }) {
  const shared = { className: "bp-icon pa-icon", "aria-label": `${label}: ${of}`, "data-tip": label, children: <Icon name={icon} /> };
  return <Tip text={label}>{newTab ? <a {...shared} href={href} target="_blank" rel="noreferrer" /> : <Link {...shared} href={href} prefetch={false} />}</Tip>;
}

/** Sends `fields` to `action`, after asking. */
export function RowButton({ icon, label, of, action, fields, confirm }: Shared & { action: Action; fields: Record<string, string>; confirm: Confirm }) {
  return (
    // A new key for a new state, so an old problem isn't carried over.
    <StayForm key={Object.values(fields).join("/")} action={action} label={label} busy="Saving…" confirm={confirm} icon={{ name: icon, of }}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </StayForm>
  );
}
