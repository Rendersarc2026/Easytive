import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { HomeLink } from "@/components/HomeLink";
import { Footer } from "@/components/sections/Footer";
import { legal, whatsapp } from "@/data/site";
import { breadcrumb, organization, schemaGraph, websiteRef } from "@/lib/schema";
import { absoluteUrl, jsonLd, SITE_LANGUAGE, siteOpenGraph } from "@/lib/site";

// Contact page: the ways to reach Easytive, all from data/site.ts. Only the
// contact details for now; the content writer's intro text goes above them.
const TITLE = "Contact Easytive";
const DESCRIPTION = "Contact Easytive on WhatsApp, by phone or by email.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  alternates: { canonical: "/contact" },
  openGraph: { ...siteOpenGraph, url: "/contact" },
  description: DESCRIPTION,
};

const structuredData = schemaGraph(
  {
    "@type": "ContactPage",
    "@id": absoluteUrl("/contact"),
    url: absoluteUrl("/contact"),
    name: TITLE,
    description: DESCRIPTION,
    inLanguage: SITE_LANGUAGE,
    isPartOf: websiteRef,
    mainEntity: organization,
  },
  breadcrumb({ name: "Contact" }),
);

export default function ContactPage() {
  const chat = `https://wa.me/${whatsapp.number}?text=${encodeURIComponent(whatsapp.message)}`;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />
      <Header />
      <main className="legal contact">
        <div className="wrap">
          <span className="label">Contact</span>
          <h1>Contact us</h1>
          <dl className="contact-list">
            <div>
              <dt>WhatsApp</dt>
              <dd>
                <a href={chat} target="_blank" rel="noopener noreferrer">
                  {whatsapp.display}
                </a>
              </dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>
                <a href={`tel:+${whatsapp.number}`}>{whatsapp.display}</a>
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${legal.email}`}>{legal.email}</a>
              </dd>
            </div>
          </dl>
          <p className="contact-note">
            <HomeLink /> does not provide medical advice. Please speak to your doctor about any medical concern.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
