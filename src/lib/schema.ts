// schema.org building blocks for the pages' JSON-LD. Render with `jsonLd` (lib/site.ts).
// Only state what the page itself shows; never invent ratings, reviewers or addresses.
import { businessAddress, legal, listings, socials, whatsapp } from "@/data/site";
import { getDict } from "@/i18n";
import type { Lang } from "@/i18n/config";
import { absoluteUrl, LANGUAGE_TAG, langUrl, SITE_NAME, SITE_URL } from "./site";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;

const logo = { "@type": "ImageObject", url: absoluteUrl("/easytive-logo.png") };

const filledIn = (v: string) => !v.includes("[");
const addressComplete = Object.values(businessAddress).every(filledIn);

/** The brand in full, for the pages about it (home, about). One organization, described in the page's language. */
export const organization = (lang: Lang) => ({
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  alternateName: ["Easytive Health", "إيزيتيف"],
  // Placeholders stay out: these must match the directory listings exactly.
  legalName: filledIn(legal.company) ? legal.company : undefined,
  url: SITE_URL,
  logo,
  description: getDict(lang).meta.brand,
  areaServed: "IN",
  knowsAbout: ["Urinary wellness", "Urinary tract health", "Bladder health", "Kidney stones", "Hydration"],
  address: addressComplete ? { "@type": "PostalAddress", ...businessAddress } : undefined,
  sameAs: [...socials.map((s) => s.href), ...listings],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    telephone: `+${whatsapp.number}`,
    email: legal.email,
    areaServed: "IN",
    availableLanguage: ["en"],
  },
});

/** The brand in short, as a publisher. Crawlers read one page at a time, so a bare @id isn't enough. */
export const publisher = {
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  url: SITE_URL,
  logo,
};

/** The language's home address, without a trailing slash. */
const siteHome = (lang: Lang) => langUrl(lang, "/").replace(/\/$/, "");
const websiteId = (lang: Lang) => `${langUrl(lang, "/")}#website`;

export const website = (lang: Lang) => ({
  "@type": "WebSite",
  "@id": websiteId(lang),
  name: SITE_NAME,
  // Other names Google may show as the site name in results.
  alternateName: lang === "ar" ? ["إيزيتيف", "Easytive Health", "easytive.com"] : ["Easytive Health", "easytive.com"],
  url: siteHome(lang),
  inLanguage: LANGUAGE_TAG[lang],
  publisher: { "@id": ORGANIZATION_ID },
});

export const websiteRef = (lang: Lang) => ({ "@type": "WebSite", "@id": websiteId(lang), name: SITE_NAME, url: siteHome(lang) });

/** The Easy Journal, as the parent of its articles. */
export const journalRef = (lang: Lang) => ({
  "@type": "Blog",
  "@id": `${langUrl(lang, "/journal")}#blog`,
  name: getDict(lang).journal.name,
  url: langUrl(lang, "/journal"),
});

/** Home › … › this page. The last step is the page itself, so it needs no path. */
export const breadcrumb = (lang: Lang, ...steps: { name: string; path?: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [{ name: getDict(lang).header.home, path: "/" }, ...steps].map((s, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: s.name,
    item: s.path ? langUrl(lang, s.path) : undefined,
  })),
});

export const schemaGraph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });
