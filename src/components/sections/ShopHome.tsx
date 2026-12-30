import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import "@/app/(store)/shop.css";
import { Arrow } from "@/components/icons";
import { ProductCard, SampleNote } from "@/components/shop/ProductCard";
import { getProductPage } from "@/data/shop";
import { moments, shopFaq, statementImages } from "@/data/shop-content";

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
                Designed around your <em>daily rhythm</em>
              </h2>
              <Link className="link" href="/shop">
                Shop all <Arrow />
              </Link>
            </div>
            <SampleNote products={products} />
            <div className="grid">
              {products.map((p) => (
                <ProductCard key={p.slug} product={p} heading="h3" />
              ))}
            </div>
          </div>
        </section>
      )}
      <section className="statement">
        <div className="wrap">
          <h2>
            A calm, daily <Chip src={statementImages.a} /> approach to urinary wellness, designed <Chip src={statementImages.b} /> for consistency{" "}
            <Chip src={statementImages.c} />, not urgency.
          </h2>
        </div>
      </section>
      <section className="moments" aria-labelledby="moments-title">
        <div className="wrap">
          <div className="shead">
            <h2 id="moments-title">
              Life, without the <em>washroom map</em>
            </h2>
          </div>
          {/* Focusable so the row can be scrolled with the keyboard on small screens. */}
          <div className="mgrid" tabIndex={0} role="group" aria-labelledby="moments-title">
            {moments.map((m) => (
              <figure key={m.label}>
                <div className="ph">
                  <Image src={m.src} alt={m.alt} fill placeholder="blur" sizes="(min-width: 1000px) 19vw, 280px" unoptimized />
                </div>
                <figcaption>
                  <small>{m.label}</small>
                  <span>{m.line}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function ShopFaq() {
  return (
    <section className="faq" aria-labelledby="faq-title">
      <div className="wrap">
        <h2 id="faq-title">
          Questions, <em>answered.</em>
        </h2>
        <Questions items={shopFaq} />
      </div>
    </section>
  );
}

/** Questions that open one by one; "Find in page" still reaches the closed ones. */
export function Questions({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="qas">
      {items.map((f) => (
        <details key={f.question}>
          <summary>{f.question}</summary>
          <p>{f.answer}</p>
        </details>
      ))}
    </div>
  );
}
