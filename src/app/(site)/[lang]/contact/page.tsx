import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { linkBrand } from "@/components/HomeLink";
import { Footer } from "@/components/sections/Footer";
import { legal, whatsapp } from "@/data/site";
import { breadcrumb, organization, schemaGraph, websiteRef } from "@/lib/schema";
import type { Dict } from "@/i18n";
import type { Lang } from "@/i18n/config";
import { currentDict } from "@/i18n/server";
import { alternates, jsonLd, LANGUAGE_TAG, langUrl, siteOpenGraph } from "@/lib/site";

// Contact page: the ways to reach Easytive, all from data/site.ts. Only the
// contact details for now; the content writer's intro text goes above them.
export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  return {
    title: { absolute: t.contact.title },
    alternates: alternates(lang, "/contact"),
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, "/contact") },
    description: t.contact.description,
  };
}

const structuredData = (lang: Lang, t: Dict) =>
  schemaGraph(
    {
      "@type": "ContactPage",
      "@id": langUrl(lang, "/contact"),
      url: langUrl(lang, "/contact"),
      name: t.contact.title,
      description: t.contact.description,
      inLanguage: LANGUAGE_TAG[lang],
      isPartOf: websiteRef(lang),
      mainEntity: organization(lang),
    },
    breadcrumb(lang, { name: t.contact.label }),
  );

export default async function ContactPage() {
  const { lang, t } = await currentDict();
  const chat = `https://wa.me/${whatsapp.number}?text=${encodeURIComponent(t.whatsapp.message)}`;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData(lang, t))} />
      <Header />
      <main className="legal contact">
        <div className="wrap">
          <span className="label">{t.contact.label}</span>
          <h1>{t.contact.heading}</h1>
          <dl className="contact-list">
            <div>
              <dt>{t.contact.whatsapp}</dt>
              <dd>
                <a href={chat} target="_blank" rel="noopener noreferrer">
                  <bdi dir="ltr">{whatsapp.display}</bdi>
                </a>
              </dd>
            </div>
            <div>
              <dt>{t.contact.phone}</dt>
              <dd>
                <a href={`tel:+${whatsapp.number}`}>
                  <bdi dir="ltr">{whatsapp.display}</bdi>
                </a>
              </dd>
            </div>
            <div>
              <dt>{t.contact.email}</dt>
              <dd>
                <a href={`mailto:${legal.email}`}>{legal.email}</a>
              </dd>
            </div>
          </dl>
          <p className="contact-note">{linkBrand(t.contact.note)}</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
