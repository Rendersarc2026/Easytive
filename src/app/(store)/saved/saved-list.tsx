"use client";

import Link from "next/link";
import { ProductCard } from "@/components/shop/ProductCard";
import { SaveButton } from "@/components/shop/SaveButton";
import type { Product } from "@/lib/catalogue";
import { useShop } from "@/lib/shop-client";

export function SavedList({ products }: { products: Product[] }) {
  const { status, customer, saved } = useShop();
  if (status === "loading") {
    return (
      <p className="shop-wait" role="status">
        Loading…
      </p>
    );
  }
  const shown = saved.flatMap((slug) => products.find((p) => p.slug === slug) ?? []);
  if (shown.length === 0) {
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
    </>
  );
}
