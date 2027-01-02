import Image from "next/image";
import Link from "next/link";
import type { Dict } from "@/i18n";
import { type Lang, localePath } from "@/i18n/config";
import { fill } from "@/i18n/fill";
import { formatPaise, type ProductCard as Card } from "@/lib/catalogue";
import { Jar } from "./Jar";

export function ProductCard({ product: p, lang, text, heading: Heading = "h2" }: { product: Card; lang: Lang; text: Dict["shop"]["card"]; heading?: "h2" | "h3" }) {
  return (
    <Link className={`card${p.availability === "sold_out" ? " out" : ""}`} href={localePath(lang, `/shop/${p.slug}`)}>
      <div className="stage">
        {p.image ? <Image src={p.image.src} alt="" fill sizes="(min-width: 1000px) 30vw, (min-width: 560px) 46vw, 92vw" /> : <Jar name={p.name} descriptor={p.descriptor} />}
        {p.availability !== "in_stock" && <span className="stock-tag">{text.stock[p.availability]}</span>}
      </div>
      <div className="meta">
        <Heading>{p.name}</Heading>
        <span className="price">{p.pricesVary ? fill(text.from, { price: formatPaise(p.fromPaise) }) : formatPaise(p.fromPaise)}</span>
        <span className="sub">{p.descriptor}</span>
      </div>
    </Link>
  );
}

/** Shown wherever sample products are, so nobody takes them for the real range. */
export function SampleNote({ products, text }: { products: { isSample: boolean }[]; text: string }) {
  if (!products.some((p) => p.isSample)) return null;
  return <p className="sample-note">{text}</p>;
}
