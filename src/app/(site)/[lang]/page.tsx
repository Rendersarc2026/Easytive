import { Header } from "@/components/Header";
import { Footer } from "@/components/sections/Footer";
import { Hero } from "@/components/sections/Hero";
import { HomeIntro } from "@/components/sections/HomeIntro";
import type { Metadata } from "next";
import { organization, schemaGraph, website } from "@/lib/schema";
import { localePath } from "@/i18n/config";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { alternates, jsonLd, langUrl, SHARE_IMAGE, siteOpenGraph } from "@/lib/site";

// Wording from the developer brief (section 4a), in the dictionaries. The <title> leads
// with the brand so a search for "easytive" matches it; share cards use the tagline.
export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  const { title, description, shareTitle, shareDescription } = t.home;
  return {
    title: { absolute: title },
    description,
    alternates: alternates(lang, "/"),
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, "/"), title: shareTitle, description: shareDescription },
    twitter: { card: "summary_large_image", site: "@easytivehealth", title: shareTitle, description: shareDescription, images: [SHARE_IMAGE] },
  };
}

// Loaded only when the store is on, so its styles don't reach the pre-launch page.
const shop = SHOP_ENABLED ? await import("@/components/sections/ShopHome") : null;

// Pre-launch page: logo + blog header, hero, the h1 and intro with the latest articles, and footer. The full site lives on the
// `abin/future-update` branch; revert this commit to bring it back at launch.
// The hero is a video (data/site.ts → heroVideo).
export default async function Home() {
  const { lang, t } = await currentDict();
  // Tells search engines who the brand is (name, logo) and what the site is called.
  const structuredData = schemaGraph(organization(lang), website(lang));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />
      <Header />
      <main id="top">
        <Hero link={{ label: t.header.about, href: localePath(lang, "/about") }} />
        {shop && <shop.ShopIntro />}
        <HomeIntro />
        {shop && <shop.ShopFaq />}
      </main>
      <Footer />
    </>
  );
}
