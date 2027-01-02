"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LANG_COOKIE, type Lang, localePath, stripLang } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { SHOP_ENABLED } from "@/lib/shop";
import { Logo } from "./Logo";

// Written out in full so that, with the store off, the build drops its code.
const ShopLinks = process.env.NEXT_PUBLIC_SHOP_ENABLED === "true" ? dynamic(() => import("./shop/ShopLinks")) : null;

// Remembered for a year. Read by proxy.ts, which picks the language of addresses without /ar.
function saveLang(lang: Lang) {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax${secure}`;
}

/** Keeps the search or filters in the address, and which order an order page shows (order-view.tsx). */
function switchTo(lang: Lang, link: HTMLAnchorElement) {
  saveLang(lang);
  link.search = window.location.search;
  link.hash = (window.history.state as { orderLink?: string } | null)?.orderLink ?? window.location.hash;
}

// Pre-launch header: a sticky white bar with the links at the start, the
// wordmark in the middle and the language button at the end. On small screens
// the links fold into a dropdown. With the store on, the account, saved and bag
// links sit beside the language button.
export function HeaderBar({ lang, text }: { lang: Lang; text: Dict["header"] }) {
  const [lined, setLined] = useState(false);
  const [open, setOpen] = useState(false);
  // Without the language, so it is the same while prerendering (/en/about) and in the browser (/about).
  const pathname = stripLang(usePathname());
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

  const nav = [
    { label: text.home, href: "/" },
    ...(SHOP_ENABLED ? [{ label: text.shop, href: "/shop" }] : []),
    { label: text.about, href: "/about" },
    { label: text.journal, href: "/journal" },
  ];
  const menu = SHOP_ENABLED ? [...nav, { label: text.saved, href: "/saved" }, { label: text.account, href: "/account" }] : nav;
  const link = (n: { href: string; label: string }, onClick?: () => void) => (
    <Link key={n.href} href={localePath(lang, n.href)} className={isActive(n.href) ? "on" : undefined} aria-current={isActive(n.href) ? "page" : undefined} onClick={onClick}>
      {n.label}
    </Link>
  );

  return (
    <header className={`site${lined ? " lined" : ""}`} ref={headerRef}>
      <div className="wrap hbar slim">
        <nav aria-label={text.primary}>{nav.map((n) => link(n))}</nav>
        <button className="menu-btn icon-btn" type="button" aria-expanded={open} aria-controls="slim-menu" aria-label={text.menu} onClick={() => setOpen((o) => !o)}>
          <span />
          <span />
          <span />
        </button>
        <Link className="logo" href={localePath(lang, "/")}>
          <Logo title={text.logo} />
        </Link>
        <div className="hbar-end">
          {ShopLinks && <ShopLinks lang={lang} text={text} />}
          {/* The same page in the other language. A full load: the page's direction and font change.
              The English address goes through /en, which saves the choice even without JavaScript. */}
          {lang === "en" ? (
            <a className="lang-switch" href={localePath("ar", pathname)} lang="ar" hrefLang="ar" onClick={(e) => switchTo("ar", e.currentTarget)}>
              العربية
            </a>
          ) : (
            <a className="lang-switch" href={pathname === "/" ? "/en" : `/en${pathname}`} lang="en" hrefLang="en" onClick={(e) => switchTo("en", e.currentTarget)}>
              English
            </a>
          )}
        </div>
      </div>
      {open && (
        <nav className="slim-drop" id="slim-menu" aria-label={text.menu}>
          {menu.map((n) => link(n, () => setOpen(false)))}
        </nav>
      )}
    </header>
  );
}
