import type { Metadata } from "next";
import { Amiri, IBM_Plex_Sans_Arabic, Playfair_Display } from "next/font/google";
import "../../globals.css";
import "../../site.css";
import { Analytics } from "@/components/Analytics";
import { CountryPrompt } from "@/components/CountryPrompt";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { LANGS } from "@/i18n/config";
import { currentDict } from "@/i18n/server";
import { LANGUAGE_TAG, SHARE_IMAGE, SITE_NAME, SITE_URL, SITE_URL_AE, siteOpenGraph } from "@/lib/site";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

// Arabic letters for the headings and the text (site.css). Not preloaded: both
// languages share this layout, and English pages never use them.
const amiri = Amiri({ variable: "--font-amiri", subsets: ["arabic"], weight: "400", preload: false });
const plexArabic = IBM_Plex_Sans_Arabic({ variable: "--font-plex-arabic", subsets: ["arabic"], weight: ["400", "600"], preload: false });

/** Both languages are built ahead of time: /en/… (shown without the /en, see proxy.ts) and /ar/…. */
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

// Defaults for every public page. Pages set their own `title` (shown as "<title> · Easytive")
// and `alternates`.
export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.brand, template: `%s · ${t.brand}` },
    description: t.meta.description,
    applicationName: SITE_NAME,
    openGraph: siteOpenGraph(lang),
    twitter: { card: "summary_large_image", site: "@easytivehealth", images: [SHARE_IMAGE] },
    formatDetection: { telephone: false, email: false, address: false },
    // Search Console / Bing Webmaster Tools ownership tags, from their "HTML tag" option.
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
      other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
    },
  };
}

export default async function SiteLayout({ children }: LayoutProps<"/[lang]">) {
  const { lang, t } = await currentDict();
  const fonts = lang === "ar" ? `${playfair.variable} ${amiri.variable} ${plexArabic.variable}` : playfair.variable;
  return (
    <html lang={LANGUAGE_TAG[lang]} dir={lang === "ar" ? "rtl" : "ltr"} data-scroll-behavior="smooth" className={`${fonts} antialiased`}>
      <body className="min-h-screen">
        {children}
        <WhatsAppButton />
        <CountryPrompt text={t.country} />
      </body>
      <Analytics siteUrls={[SITE_URL, SITE_URL_AE]} />
    </html>
  );
}
