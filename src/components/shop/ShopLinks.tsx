"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useShop } from "@/lib/shop-client";
import "./shop-links.css";

/** Right side of the header while the store is on. Small screens keep the bag; the rest is in the menu. */
export default function ShopLinks() {
  const { cart, customer } = useShop();
  const pathname = usePathname();
  const current = (href: string) => (pathname === href ? "page" : undefined);
  const count = cart?.count ?? 0;
  return (
    <div className="shop-links">
      <Link className="wide" href="/account" aria-current={current("/account")}>
        {customer ? "Account" : "Sign in"}
      </Link>
      <Link className="wide" href="/saved" aria-current={current("/saved")}>
        Saved
      </Link>
      <Link href="/bag" aria-current={current("/bag")}>
        Bag{count > 0 && <> ({count})</>}
      </Link>
    </div>
  );
}
