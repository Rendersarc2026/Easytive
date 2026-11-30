import { Header } from "@/components/Header";
import { Footer } from "@/components/sections/Footer";
import { Hero } from "@/components/sections/Hero";
import { HomeIntro } from "@/components/sections/HomeIntro";
import type { Metadata } from "next";
import { socials } from "@/data/site";
import { absoluteUrl, jsonLd, SITE_DESCRIPTION, SITE_NAME, SITE_URL, siteOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...siteOpenGraph, url: "/" },
};

// Tells search engines who the brand is (name, logo) and what the site is called.
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: absoluteUrl("/easytive-logo.png"),
      description: SITE_DESCRIPTION,
      sameAs: socials.map((s) => s.href),
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

// Pre-launch page: logo + blog header, hero, a short intro with the latest articles, and footer. The full site lives on the
// `abin/future-update` branch; revert this commit to bring it back at launch.
// The hero is a video (data/site.ts → heroVideo).
export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />
      <Header />
      <main id="top">
        <Hero />
        <HomeIntro />
      </main>
      <Footer />
    </>
  );
}
