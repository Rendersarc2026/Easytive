"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { prelaunchNav } from "@/data/site";
import { SHOP_ENABLED } from "@/lib/shop";
import { Logo } from "./Logo";

// Written out in full so that, with the store off, the build drops its code.
const ShopLinks = process.env.NEXT_PUBLIC_SHOP_ENABLED === "true" ? dynamic(() => import("./shop/ShopLinks")) : null;
const menu = SHOP_ENABLED ? [...prelaunchNav, { label: "Saved", href: "/saved" }, { label: "Account", href: "/account" }] : prelaunchNav;

// Pre-launch header: a sticky white bar with the links on the left and the
// wordmark in the middle. On small screens the links fold into a dropdown.
// With the store on, account, saved and bag links sit on the right.
export function Header() {
  const [lined, setLined] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement | null>(null);

  // Links stay lit on their sub-pages (/journal → /journal/<slug>).
  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

  useEffect(() => {
    const onScroll = () => setLined(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Widening the window past the menu breakpoint closes the dropdown, so it
  // isn't still open when the screen narrows again.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 901px)");
    const onChange = () => wide.matches && setOpen(false);
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  // While the dropdown is open, Esc or a click outside closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  const link = (n: { href: string; label: string }, onClick?: () => void) => (
    <Link key={n.href} href={n.href} className={isActive(n.href) ? "on" : undefined} aria-current={isActive(n.href) ? "page" : undefined} onClick={onClick}>
      {n.label}
    </Link>
  );

  return (
    <header className={`site${lined ? " lined" : ""}`} ref={headerRef}>
      <div className="wrap hbar slim">
        <nav aria-label="Primary">{prelaunchNav.map((n) => link(n))}</nav>
        <button className="menu-btn icon-btn" type="button" aria-expanded={open} aria-controls="slim-menu" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
          <span />
          <span />
          <span />
        </button>
        <Link className="logo" href="/">
          <Logo title="Easytive home" />
        </Link>
        {ShopLinks && <ShopLinks />}
      </div>
      {open && (
        <nav className="slim-drop" id="slim-menu" aria-label="Menu">
          {menu.map((n) => link(n, () => setOpen(false)))}
        </nav>
      )}
    </header>
  );
}
