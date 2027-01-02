import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import "@/app/(site)/[lang]/(store)/shop.css";
import { Arrow } from "@/components/icons";
import { Emphasis } from "@/components/Emphasis";
import { ProductCard, SampleNote } from "@/components/shop/ProductCard";
import { getProductPage } from "@/data/shop";
import { momentImages, statementImages } from "@/data/shop-content";
import { localePath } from "@/i18n/config";
import { rich } from "@/i18n/rich";
import { currentDict } from "@/i18n/server";

// Store sections of the home page, from the approved design. ShopIntro goes
// between the hero and the intro, ShopFaq after the journal.

/** Two rows on a wide screen; the rest are a click away. */
const HOME_PRODUCTS = 6;

function Chip({ src }: { src: StaticImageData }) {
  return (
    <span className="chipimg" aria-hidden="true">
      <Image src={src} alt="" fill sizes="96px" unoptimized />
    </span>
  );
}

export async function ShopIntro() {
  const { lang, t } = await currentDict();
  const text = t.shopHome;
  const loaded = await getProductPage().catch((err: unknown) => {
    // On the live site the error must go on: the page then keeps its last good copy.
    if (process.env.NODE_ENV !== "development") throw err;
    return null;
  });
  const products = (loaded?.products ?? []).slice(0, HOME_PRODUCTS);
  return (
    <>
      {!loaded && (
        <div className="wrap">
          <p className="sample-note">Products can’t load because the store API isn’t running. Start it in a second terminal with: npm run api dev</p>
        </div>
      )}
      {products.length > 0 && (
        <section className="products" aria-labelledby="home-shop-title">
          <div className="wrap">
            <div className="shead">
              <h2 id="home-shop-title">
                <Emphasis text={text.products} />
              </h2>
              <Link className="link" href={localePath(lang, "/shop")}>
                {text.all} <Arrow />
              </Link>
            </div>
            <SampleNote products={products} text={t.shop.sample} />
            <div className="grid">
              {products.map((p) => (
                <ProductCard key={p.slug} product={p} lang={lang} text={t.shop.card} heading="h3" />
              ))}
            </div>
          </div>
        </section>
      )}
      <section className="statement">
        <div className="wrap">
          <h2>{rich(text.statement, { a: <Chip src={statementImages.a} />, b: <Chip src={statementImages.b} />, c: <Chip src={statementImages.c} /> })}</h2>
        </div>
      </section>
      <section className="moments" aria-labelledby="moments-title">
        <div className="wrap">
          <div className="shead">
            <h2 id="moments-title">
              <Emphasis text={text.momentsTitle} />
            </h2>
          </div>
          {/* Focusable so the row can be scrolled with the keyboard on small screens. */}
          <div className="mgrid" tabIndex={0} role="group" aria-labelledby="moments-title">
            {momentImages.map(({ name, src }) => (
              <figure key={name}>
                <div className="ph">
                  <Image src={src} alt={text.moments[name].alt} fill placeholder="blur" sizes="(min-width: 1000px) 19vw, 280px" unoptimized />
                </div>
                <figcaption>
                  <small>{text.moments[name].label}</small>
                  <span>{text.moments[name].line}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export async function ShopFaq() {
  const text = (await currentDict()).t.shopHome;
  return (
    <section className="faq" aria-labelledby="faq-title">
      <div className="wrap">
        <h2 id="faq-title">
          <Emphasis text={text.faqTitle} />
        </h2>
        <Questions items={text.faq} />
      </div>
    </section>
  );
}

/** Questions that open one by one; "Find in page" still reaches the closed ones. */
export function Questions({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="qas">
      {items.map((f) => (
        // Questions written in the admin are in English.
        <details key={f.question} dir="auto">
          <summary>{f.question}</summary>
          <p>{f.answer}</p>
        </details>
      ))}
    </div>
  );
}
