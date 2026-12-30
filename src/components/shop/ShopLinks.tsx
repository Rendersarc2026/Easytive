"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useShop } from "@/lib/shop-client";
import { BagIcon, HeartIcon, PersonIcon } from "./icons";
import "./shop-links.css";

/** Right side of the header while the store is on. Small screens keep the bag; the rest is in the menu. */
export default function ShopLinks() {
  const { cart, customer } = useShop();
  const pathname = usePathname();
  const current = (href: string) => (pathname === href ? "page" : undefined);
  const count = cart?.count ?? 0;
  const account = customer ? "Account" : "Sign in";
  return (
    <div className="shop-links">
      <Link className="wide" href="/account" title={account} aria-current={current("/account")}>
        <PersonIcon filled={Boolean(customer)} />
        <span className="sr">{account}</span>
      </Link>
      <Link className="wide" href="/saved" title="Saved" aria-current={current("/saved")}>
        <HeartIcon />
        <span className="sr">Saved</span>
      </Link>
      <Link href="/bag" title="Bag" aria-current={current("/bag")}>
        <BagIcon />
        <span className="sr">Bag{count > 0 && `, ${count} ${count === 1 ? "item" : "items"}`}</span>
        {count > 0 && (
          <span className="bag-count" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </div>
  );
}
