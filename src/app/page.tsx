import { Header } from "@/components/Header";
import { Footer } from "@/components/sections/Footer";
import { Hero } from "@/components/sections/Hero";
import { HomeIntro } from "@/components/sections/HomeIntro";
import type { Metadata } from "next";
import { organization, schemaGraph, website } from "@/lib/schema";
import { jsonLd, siteOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...siteOpenGraph, url: "/" },
};

// Tells search engines who the brand is (name, logo) and what the site is called.
const structuredData = schemaGraph(organization, website);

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
