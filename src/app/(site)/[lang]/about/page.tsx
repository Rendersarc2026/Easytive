import type { Metadata } from "next";
import { Emphasis } from "@/components/Emphasis";
import { linkBrand } from "@/components/HomeLink";
import { Header } from "@/components/Header";
import { Board } from "@/components/sections/Board";
import { Footer } from "@/components/sections/Footer";
import { getSiteData } from "@/data/store";
import { breadcrumb, organization, schemaGraph, websiteRef } from "@/lib/schema";
import type { Dict } from "@/i18n";
import { type Lang, localePath } from "@/i18n/config";
import { currentDict } from "@/i18n/server";
import { alternates, jsonLd, LANGUAGE_TAG, langUrl, siteOpenGraph } from "@/lib/site";

// About page. The English copy follows the "About Easytive" brief word for word
// (data/site.ts, with any section saved in the database over it); the Arabic is in i18n/ar.ts.
export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  return {
    title: { absolute: t.about.title },
    alternates: alternates(lang, "/about"),
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, "/about") },
    description: t.about.description,
  };
}

// The page about the brand, with the brand as its subject. The doctors are left
// out: they are placeholders, and the section is hidden.
const structuredData = (lang: Lang, t: Dict) =>
  schemaGraph(
    {
      "@type": "AboutPage",
      "@id": langUrl(lang, "/about"),
      url: langUrl(lang, "/about"),
      name: t.about.title,
      description: t.about.description,
      inLanguage: LANGUAGE_TAG[lang],
      isPartOf: websiteRef(lang),
      mainEntity: organization(lang),
    },
    breadcrumb(lang, { name: t.about.crumb }),
  );

// "Meet the minds behind the science" team section — hidden for now.
// Flip to true to show it again.
const SHOW_TEAM = false;

export default async function AboutPage() {
  const { lang, t } = await currentDict();
  const { about, doctors } = await getSiteData(lang);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData(lang, t))} />
      <Header />
      <main className="about">
        <section className="about-intro">
          <div className="wrap">
            <span className="label">{linkBrand(about.eyebrow)}</span>
            <h1>
              <Emphasis text={about.heading} />
            </h1>
            <p>{linkBrand(about.intro)}</p>
          </div>
        </section>

        <section className="note" aria-label={t.about.storyLabel}>
          <div className="wrap">
            <p className="l">{linkBrand(about.statement)}</p>
            <div className="r">
              {about.story.map((p, i) => (
                <p key={i}>{linkBrand(p)}</p>
              ))}
            </div>
          </div>
        </section>

        {about.principles.length > 0 && (
          <section className="about-values">
            <div className="wrap">
              <div className="shead">
                <h2>
                  <Emphasis text={about.valuesHeading} />
                </h2>
              </div>
              <div className="posts">
                {about.principles.map((p, i) => (
                  <article className="post" key={i}>
                    <span className="label">{linkBrand(p.label)}</span>
                    <h3>{linkBrand(p.title)}</h3>
                    <p>{linkBrand(p.body)}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {SHOW_TEAM && (
          <Board
            doctors={doctors}
            title={<Emphasis text={about.teamHeading} />}
            sub={about.teamSub}
            link={{ label: t.journal.all, href: localePath(lang, "/journal") }}
          />
        )}
      </main>
      <Footer />
    </>
  );
}
