import { type Lang, localePath } from "@/i18n/config";

// The site's public address, for canonical links, the sitemap and share cards.
// Set SITE_URL in the server's .env (https://www.easytive.com). It is read at build
// time, so rebuild after changing it; deploy/deploy.sh refuses to build without it.
export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/**
 * Public address of the Arabic-first domain (https://www.easytive.ae), or null while
 * it isn't in use. Visitors there get Arabic unless they chose English (proxy.ts), and
 * search engines are told the Arabic pages live there. Read at build time, like SITE_URL.
 */
export const SITE_URL_AE = process.env.SITE_URL_AE?.trim().replace(/\/+$/, "") || null;

export const SITE_NAME = "Easytive";

/** Each language as search engines and browsers read it (html lang, schema.org inLanguage). English readers are in India. */
export const LANGUAGE_TAG: Record<Lang, string> = { en: "en-IN", ar: "ar" };

/**
 * Share card for pages without a picture of their own (public/og-logo.png, 1200×630).
 * Give the file a new name whenever the picture changes: WhatsApp, Facebook and
 * others cache share images by URL and would keep showing the old one.
 */
export const SHARE_IMAGE = { url: "/og-logo.png", width: 1200, height: 630, alt: "Easytive logo" };

/**
 * A stored photo resized for share cards. The originals can be several MB,
 * which WhatsApp and others refuse to preview.
 */
export const shareImageUrl = (mediaPath: string) => `${mediaPath}?w=1200&f=jpg`;

/**
 * Open Graph defaults. A page that sets its own `openGraph` replaces the layout's
 * whole object (Next.js doesn't merge it), so pages spread this and add their `url`.
 */
export const siteOpenGraph = (lang: Lang) => ({ type: "website" as const, siteName: SITE_NAME, locale: lang === "ar" ? "ar_AE" : "en_IN", images: [SHARE_IMAGE] });

/** Absolute URL for a site path ("/journal" → "https://…/journal"). */
export const absoluteUrl = (path: string) => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * The main address of a public page in a language. The same pages answer on both
 * domains, so canonical links, hreflang, the sitemap and structured data all use
 * this one: English on SITE_URL, Arabic on the .ae domain once that is in use.
 */
export const langUrl = (lang: Lang, path: string) => `${(lang === "ar" && SITE_URL_AE) || SITE_URL}${localePath(lang, path)}`;

/** Canonical link and language versions of a page. `arabic: false` for an article without an Arabic text. */
export function alternates(lang: Lang, path: string, { arabic = true } = {}) {
  const en = langUrl("en", path);
  return {
    canonical: langUrl(lang, path),
    languages: arabic ? { en, ar: langUrl("ar", path), "x-default": en } : undefined,
  };
}

/** JSON-LD for a <script type="application/ld+json">; "<" is escaped so text can't close the tag. */
export const jsonLd = (data: object) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });

/** First ~155 characters of some text, cut at a word, for meta descriptions. */
export function excerpt(text: string, max = 155): string {
  const clean = text.replace(/\*([^*\n]+)\*/g, "$1").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : max).replace(/[,;:.\s]+$/, "")}…`;
}
