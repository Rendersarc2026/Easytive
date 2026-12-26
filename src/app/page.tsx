import { Header } from "@/components/Header";
import { Footer } from "@/components/sections/Footer";
import { Hero } from "@/components/sections/Hero";
import { HomeIntro } from "@/components/sections/HomeIntro";
import type { Metadata } from "next";
import { organization, schemaGraph, website } from "@/lib/schema";
import { SHOP_ENABLED } from "@/lib/shop";
import { jsonLd, SHARE_IMAGE, siteOpenGraph } from "@/lib/site";

// Wording from the developer brief (section 4a). The <title> leads with the
// brand so a search for "easytive" matches it; share cards use the tagline.
const SHARE_TITLE = "Easytive: science-led health care for a bigger life";
const SHARE_DESCRIPTION =
  "A science-led health brand committed to expanding the possibilities of everyday life, starting with urinary wellness.";

export const metadata: Metadata = {
  title: { absolute: "Easytive: science-led health, starting with urinary wellness" },
  description:
    "Easytive is a science-led health brand. Doctor-written guides on urinary wellness today, with more areas of everyday health to come.",
  alternates: { canonical: "/" },
  openGraph: { ...siteOpenGraph, url: "/", title: SHARE_TITLE, description: SHARE_DESCRIPTION },
  twitter: { card: "summary_large_image", site: "@easytivehealth", title: SHARE_TITLE, description: SHARE_DESCRIPTION, images: [SHARE_IMAGE] },
};

// Tells search engines who the brand is (name, logo) and what the site is called.
const structuredData = schemaGraph(organization, website);

// Pre-launch page: logo + blog header, hero, the h1 and intro with the latest articles, and footer. The full site lives on the
// `abin/future-update` branch; revert this commit to bring it back at launch.
// The hero is a video (data/site.ts → heroVideo).
// With SHOP_ENABLED the store sections go around the intro (sections/ShopHome.tsx).
// Loaded only then, so the pre-launch page carries none of their code or styles.
export default async function Home() {
  const shop = SHOP_ENABLED ? await import("@/components/sections/ShopHome") : null;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />
      <Header />
      <main id="top">
        <Hero />
        {shop && <shop.ShopIntro />}
        <HomeIntro />
        {shop && <shop.ShopFaq />}
      </main>
      <Footer />
    </>
  );
}
