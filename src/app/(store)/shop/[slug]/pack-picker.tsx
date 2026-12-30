"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AVAILABILITY_TEXT, formatPaise, type Product, type Variant } from "@/lib/catalogue";
import { addToBag, api, useShop } from "@/lib/shop-client";

/** Pack choice, price, stock state and the bag button. */
export function PackPicker({ slug, variants: built }: { slug: string; variants: Variant[] }) {
  // The page may have been made a while ago. Stock and prices are asked for again, since they decide what can be bought.
  const [variants, setVariants] = useState(built);
  useEffect(() => {
    let here = true;
    api<{ product: Product }>("GET", `/products/${slug}`).then(
      ({ product }) => here && product.variants.length > 0 && setVariants(product.variants),
      () => {}, // The page's own copy will do; the bag checks again anyway.
    );
    return () => {
      here = false;
    };
  }, [slug]);
  const [id, setId] = useState((variants.find((v) => v.availability !== "sold_out") ?? variants[0]).id);
  const v = variants.find((x) => x.id === id) ?? variants[0];
  const soldOut = v.availability === "sold_out";
  const { cart, status } = useShop();
  const [adding, setAdding] = useState(false);
  const [result, setResult] = useState<{ added: string } | { problem: string } | null>(null);
  const add = async () => {
    setAdding(true);
    setResult(null);
    try {
      await addToBag(v.id);
      setResult({ added: v.name });
    } catch (err) {
      setResult({ problem: (err as Error).message });
    } finally {
      setAdding(false);
    }
  };
  return (
    <div className="buy">
      <div aria-live="polite">
        <p className="buy-price">
          {formatPaise(v.pricePaise)}
          {v.mrpPaise > v.pricePaise && (
            <s>
              <span className="sr">MRP </span>
              {formatPaise(v.mrpPaise)}
            </s>
          )}
        </p>
        <p className="buy-tax">MRP includes all taxes</p>
        <p className={`buy-stock ${v.availability}`}>{AVAILABILITY_TEXT[v.availability]}</p>
      </div>
      {variants.length > 1 ? (
        <fieldset className="packs">
          <legend>Pack</legend>
          {variants.map((x) => (
            <label key={x.id}>
              <input type="radio" name="pack" value={x.id} checked={x.id === id} onChange={() => setId(x.id)} />
              <span>
                {x.name}
                {x.availability === "sold_out" && <small>Sold out</small>}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="buy-pack">{v.name}</p>
      )}
      <button className="btn btn-dark buy-add" type="button" disabled={soldOut || adding || status === "loading"} onClick={add}>
        {soldOut ? "Sold out" : adding ? "Adding…" : "Add to bag"}
      </button>
      <div role="status" className="buy-result">
        {result && "added" in result && (
          <>
            {result.added} added. <Link href="/bag">View bag ({cart?.count ?? 0})</Link>
          </>
        )}
        {result && "problem" in result && <span className="form-problem">{result.problem}</span>}
      </div>
    </div>
  );
}
