import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoader } from "@/components/PageLoader";
import { Questions } from "@/components/sections/ShopHome";
import { Jar } from "@/components/shop/Jar";
import { SaveButton } from "@/components/shop/SaveButton";
import { SampleNote } from "@/components/shop/ProductCard";
import { getProduct, getProductPage } from "@/data/shop";
import type { Product } from "@/lib/catalogue";
import { breadcrumb, schemaGraph } from "@/lib/schema";
import { type Lang, localePath } from "@/i18n/config";
import { currentDict, currentLang } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { absoluteUrl, alternates, excerpt, jsonLd, langUrl, SHARE_IMAGE, shareImageUrl, siteOpenGraph } from "@/lib/site";
import { PackPicker } from "./pack-picker";

// The slug is request data, so the product streams inside <Suspense> while the
// header and footer show at once (same as /journal/[slug]).

// The first page of the shop is built ahead; other products are made on their first visit.
// Cache Components needs at least one address at build time, even with no products.
export async function generateStaticParams() {
  const slugs = SHOP_ENABLED ? (await getProductPage()).products.map((p) => ({ slug: p.slug })) : [];
  return slugs.length ? slugs : [{ slug: "product" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/shop/[slug]">): Promise<Metadata> {
  const p = SHOP_ENABLED ? await getProduct((await params).slug) : undefined;
  if (!p) return {};
  const lang = await currentLang();
  const path = `/shop/${p.slug}`;
  const description = p.descriptor || excerpt(p.description);
  const images = p.images[0] ? [{ url: shareImageUrl(p.images[0].src), alt: p.images[0].alt }] : [SHARE_IMAGE];
  return {
    title: p.name,
    description,
    alternates: alternates(lang, path),
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, path), title: p.name, description, images },
    robots: p.isSample ? { index: false } : undefined,
  };
}

/** Price and stock for search results. Not for samples: their prices are made up. */
function productJsonLd(p: Product, lang: Lang, shopName: string) {
  const url = langUrl(lang, `/shop/${p.slug}`);
  return schemaGraph(
    {
      "@type": "Product",
      "@id": `${url}#product`,
      name: p.name,
      description: excerpt(p.description || p.descriptor),
      image: p.images.map((i) => absoluteUrl(i.src)),
      brand: { "@type": "Brand", name: "Easytive" },
      offers: p.variants.map((v) => ({
        "@type": "Offer",
        url,
        sku: v.sku,
        name: v.name,
        price: (v.pricePaise / 100).toFixed(2),
        priceCurrency: "INR",
        availability: `https://schema.org/${{ in_stock: "InStock", low: "LimitedAvailability", sold_out: "OutOfStock" }[v.availability]}`,
      })),
    },
    breadcrumb(lang, { name: shopName, path: "/shop" }, { name: p.name }),
  );
}

export default function ProductPage({ params }: PageProps<"/[lang]/shop/[slug]">) {
  // Here as well as in the layout: Next renders both at build time, and with the
  // store off there may be no API to ask.
  if (!SHOP_ENABLED) notFound();
  return (
    <Suspense fallback={<PageLoader />}>
      <ProductDetails params={params} />
    </Suspense>
  );
}

async function ProductDetails({ params }: { params: PageProps<"/[lang]/shop/[slug]">["params"] }) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const { lang, t } = await currentDict();
  const text = t.shop.product;

  // Only what has been filled in: a blank legal detail is left out, not guessed.
  const pack = [
    [text.origin, p.countryOfOrigin],
    [text.shelfLife, p.shelfLife],
    [text.maker, p.manufacturer],
    [text.fssai, p.fssaiLicence],
    [text.hsn, p.hsnCode],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <article className="wrap pdp">
      {!p.isSample && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(productJsonLd(p, lang, t.shop.list.title))} />}
      <div className="pdp-photos">
        {p.images.length > 0 ? (
          p.images.map((i, n) => (
            <div className="stage" key={i.src}>
              <Image src={i.src} alt={i.alt} fill preload={n === 0} sizes="(min-width: 900px) 52vw, 92vw" />
            </div>
          ))
        ) : (
          <div className="stage">
            <Jar name={p.name} descriptor={p.descriptor} pack={p.variants[0]?.name} />
          </div>
        )}
      </div>
      <div className="pdp-info">
        <Link className="pdp-cat" href={localePath(lang, `/shop?category=${p.category.slug}`)}>
          {p.category.name}
        </Link>
        <h1>{p.name}</h1>
        {p.descriptor && <p className="pdp-desc">{p.descriptor}</p>}
        <SampleNote products={[p]} text={t.shop.sample} />
        <PackPicker slug={p.slug} variants={p.variants} />
        <SaveButton slug={p.slug} name={p.name} />
        {/* What the admin typed is in English: dir="auto" keeps it readable on the Arabic page. */}
        {p.description && <p className="pdp-text" dir="auto">{p.description}</p>}
        {p.ingredients.length > 0 && (
          <section>
            <h2>{text.ingredients}</h2>
            <ul className="ings">
              {p.ingredients.map((i) => (
                <li key={i.name}>
                  <bdi>{i.name}</bdi>
                  {i.dose && <bdi>{i.dose}</bdi>}
                </li>
              ))}
            </ul>
            {p.ingredients.some((i) => !i.dose) && <p className="pdp-small">{text.doseSoon}</p>}
          </section>
        )}
        {p.directions && (
          <section>
            <h2>{text.directions}</h2>
            <p className="pdp-text" dir="auto">{p.directions}</p>
          </section>
        )}
        {p.warnings && (
          <section>
            <h2>{text.warnings}</h2>
            <p className="pdp-text" dir="auto">{p.warnings}</p>
          </section>
        )}
        {p.faqs.length > 0 && (
          <section>
            <h2>{text.questions}</h2>
            <Questions items={p.faqs} />
          </section>
        )}
        {pack.length > 0 && (
          <section>
            <h2>{text.details}</h2>
            <dl className="pack-details">
              {pack.map(([term, value]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd dir="auto">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <p className="pdp-small">{text.disclaimer}</p>
      </div>
    </article>
  );
}
