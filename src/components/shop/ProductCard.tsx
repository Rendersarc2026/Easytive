import Image from "next/image";
import Link from "next/link";
import { AVAILABILITY_TEXT, formatPaise, type ProductCard as Card } from "@/lib/catalogue";
import { Jar } from "./Jar";

export function ProductCard({ product: p, heading: Heading = "h2" }: { product: Card; heading?: "h2" | "h3" }) {
  return (
    <Link className={`card${p.availability === "sold_out" ? " out" : ""}`} href={`/shop/${p.slug}`}>
      <div className="stage">
        {p.image ? <Image src={p.image.src} alt="" fill sizes="(min-width: 1000px) 30vw, (min-width: 560px) 46vw, 92vw" /> : <Jar name={p.name} descriptor={p.descriptor} />}
        {p.availability !== "in_stock" && <span className="stock-tag">{AVAILABILITY_TEXT[p.availability]}</span>}
      </div>
      <div className="meta">
        <Heading>{p.name}</Heading>
        <span className="price">
          {p.pricesVary && "From "}
          {formatPaise(p.fromPaise)}
        </span>
        <span className="sub">{p.descriptor}</span>
      </div>
    </Link>
  );
}

/** Shown wherever sample products are, so nobody takes them for the real range. */
export function SampleNote({ products }: { products: { isSample: boolean }[] }) {
  if (!products.some((p) => p.isSample)) return null;
  return <p className="sample-note">Sample products. Names, prices and details are not final. Orders are for testing only.</p>;
}
