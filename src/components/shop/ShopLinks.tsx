"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Dict } from "@/i18n";
import { type Lang, localePath, stripLang } from "@/i18n/config";
import { plural } from "@/i18n/fill";
import { useShop } from "@/lib/shop-client";
import { BagIcon, HeartIcon, PersonIcon } from "./icons";
import "./shop-links.css";

/** At the end of the header while the store is on. Small screens keep the bag; the rest is in the menu. */
export default function ShopLinks({ lang, text }: { lang: Lang; text: Dict["header"] }) {
  const { cart, customer } = useShop();
  const pathname = stripLang(usePathname());
  const link = (href: string) => ({ href: localePath(lang, href), "aria-current": pathname === href ? ("page" as const) : undefined });
  const count = cart?.count ?? 0;
  const account = customer ? text.account : text.signIn;
  return (
    <div className="shop-links">
      <Link className="wide" {...link("/account")} title={account}>
        <PersonIcon filled={Boolean(customer)} />
        <span className="sr">{account}</span>
      </Link>
      <Link className="wide" {...link("/saved")} title={text.saved}>
        <HeartIcon />
        <span className="sr">{text.saved}</span>
      </Link>
      <Link {...link("/bag")} title={text.bag}>
        <BagIcon />
        <span className="sr">{count > 0 ? plural(lang, text.bagItems, count) : text.bag}</span>
        {count > 0 && (
          <span className="bag-count" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </div>
  );
}
