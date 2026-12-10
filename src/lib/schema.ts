// schema.org building blocks for the pages' JSON-LD. Render with `jsonLd` (lib/site.ts).
// Only state what the page itself shows; never invent ratings, reviewers or addresses.
import { businessAddress, legal, listings, socials, whatsapp } from "@/data/site";
import { absoluteUrl, SITE_DESCRIPTION, SITE_LANGUAGE, SITE_NAME, SITE_URL } from "./site";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const JOURNAL_ID = `${absoluteUrl("/journal")}#blog`;

const filledIn = (v: string) => !v.includes("[");
const addressComplete = Object.values(businessAddress).every(filledIn);

/** The brand in full, for the pages about it (home, about). */
export const organization = {
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  alternateName: ["Easytive Health"],
  // Placeholders stay out: these must match the directory listings exactly.
  legalName: filledIn(legal.company) ? legal.company : undefined,
  url: SITE_URL,
  logo: { "@type": "ImageObject", url: absoluteUrl("/easytive-logo.png") },
  description: SITE_DESCRIPTION,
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
};

/** The brand in short, as a publisher. Crawlers read one page at a time, so a bare @id isn't enough. */
export const publisher = {
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  url: SITE_URL,
  logo: organization.logo,
};

export const website = {
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  name: SITE_NAME,
  // Other names Google may show as the site name in results.
  alternateName: ["Easytive Health", "easytive.com"],
  url: SITE_URL,
  inLanguage: SITE_LANGUAGE,
  publisher: { "@id": ORGANIZATION_ID },
};

export const websiteRef = { "@type": "WebSite", "@id": WEBSITE_ID, name: SITE_NAME, url: SITE_URL };

/** The Easy Journal, as the parent of its articles. */
export const journalRef = { "@type": "Blog", "@id": JOURNAL_ID, name: "The Easy Journal", url: absoluteUrl("/journal") };

/** Home › … › this page. The last step is the page itself, so it needs no path. */
export const breadcrumb = (...steps: { name: string; path?: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Home", path: "/" }, ...steps].map((s, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: s.name,
    item: s.path ? absoluteUrl(s.path) : undefined,
  })),
});

export const schemaGraph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });
