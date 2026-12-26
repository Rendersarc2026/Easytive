import Image from "next/image";
import Link from "next/link";
import { AVAILABILITY_TEXT, formatPaise, lowestPrice, type Product } from "@/lib/catalogue";
import { Jar } from "./Jar";

export function ProductCard({ product: p, heading: Heading = "h2" }: { product: Product; heading?: "h2" | "h3" }) {
  const photo = p.images[0];
  const prices = new Set(p.variants.map((v) => v.pricePaise));
  return (
    <Link className={`card${p.availability === "sold_out" ? " out" : ""}`} href={`/shop/${p.slug}`}>
      <div className="stage">
        {photo ? <Image src={photo.src} alt="" fill sizes="(min-width: 1000px) 30vw, (min-width: 560px) 46vw, 92vw" /> : <Jar name={p.name} descriptor={p.descriptor} />}
        {p.availability !== "in_stock" && <span className="stock-tag">{AVAILABILITY_TEXT[p.availability]}</span>}
      </div>
      <div className="meta">
        <Heading>{p.name}</Heading>
        <span className="price">
          {prices.size > 1 && "From "}
          {formatPaise(lowestPrice(p))}
        </span>
        <span className="sub">{p.descriptor}</span>
      </div>
    </Link>
  );
}

/** Shown wherever sample products are, so nobody takes them for the real range. */
export function SampleNote({ products }: { products: Product[] }) {
  if (!products.some((p) => p.isSample)) return null;
  return <p className="sample-note">Sample products. Names, prices and details are not final, and nothing can be ordered yet.</p>;
}
