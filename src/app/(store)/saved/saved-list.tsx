"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductCard } from "@/components/shop/ProductCard";
import { SaveButton } from "@/components/shop/SaveButton";
import type { ProductCard as ProductCardData } from "@/lib/catalogue";
import { api, useShop } from "@/lib/shop-client";

/** How many are asked for at a time. */
const STEP = 12;

export function SavedList() {
  const { status, customer, saved } = useShop();
  const [limit, setLimit] = useState(STEP);
  // Null once asked for and not on sale any more.
  const [cards, setCards] = useState<Record<string, ProductCardData | null>>({});
  const [problem, setProblem] = useState("");
  const wanted = saved.slice(0, limit);
  const missing = wanted.filter((slug) => !Object.hasOwn(cards, slug)).slice(0, STEP).join(",");

  useEffect(() => {
    if (!missing || problem) return;
    let isWanted = true;
    api<{ products: ProductCardData[] }>("GET", `/products?${new URLSearchParams({ slugs: missing })}`).then(
      ({ products }) => isWanted && setCards((had) => ({ ...had, ...Object.fromEntries(missing.split(",").map((slug) => [slug, products.find((p) => p.slug === slug) ?? null])) })),
      (err: Error) => isWanted && setProblem(err.message),
    );
    return () => {
      isWanted = false;
    };
  }, [missing, problem]);

  const shown = wanted.flatMap((slug) => cards[slug] ?? []);
  if (problem) {
    return (
      <div className="shop-empty" role="alert">
        <p>{problem}</p>
        <button className="btn" type="button" onClick={() => setProblem("")}>
          Try again
        </button>
      </div>
    );
  }
  if (status === "loading" || (missing && shown.length === 0)) {
    return (
      <p className="shop-wait" role="status">
        Loading…
      </p>
    );
  }
  if (shown.length === 0 && saved.length <= limit) {
    return (
      <div className="shop-empty">
        <h2>Nothing saved yet</h2>
        <p>Press Save on a product to find it here later.</p>
        <Link className="btn btn-dark" href="/shop">
          See the shop
        </Link>
      </div>
    );
  }
  return (
    <>
      {!customer && (
        <p className="shop-count">
          Kept on this device only. <Link href="/account">Sign in</Link> to see them anywhere.
        </p>
      )}
      <div className="grid">
        {shown.map((p) => (
          <div className="saved-item" key={p.slug}>
            <ProductCard product={p} />
            <SaveButton slug={p.slug} name={p.name} />
          </div>
        ))}
      </div>
      {saved.length > limit && (
        <button className="btn saved-more" type="button" onClick={() => setLimit(limit + STEP)}>
          Show more
        </button>
      )}
    </>
  );
}
