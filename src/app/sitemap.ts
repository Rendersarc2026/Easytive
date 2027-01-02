import type { MetadataRoute } from "next";
import { getSitemapPosts } from "@/data/blog";
import { ABOUT_COPY_UPDATED, legalComplete } from "@/data/site";
import { getSitemapProducts } from "@/data/shop";
import { getAboutSavedAt } from "@/data/store";
import { SHOP_ENABLED } from "@/lib/shop";
import { alternates, langUrl } from "@/lib/site";

const newest = (dates: (string | undefined)[]) => dates.reduce<string | undefined>((max, d) => (d && (!max || d > max) ? d : max), undefined);

// /sitemap.xml: the public pages plus every published article, in both languages. One
// sitemap covers both domains: robots.txt on each names it, which is how search
// engines accept addresses of another domain in it. Follows the
// blog cache, so a new post shows up here when the admin saves it. An
// article's lastmod is its last save, so edits get recrawled.
// The home page lists the latest articles, so it changes when they do; About
// changes with its copy in data/site.ts or its saved section, whichever is newer.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, aboutSaved] = await Promise.all([getSitemapPosts(), getAboutSavedAt()]);
  // Without sample products: those are kept out of search engines.
  const products = SHOP_ENABLED ? await getSitemapProducts() : [];
  const latest = newest(posts.map((p) => p.updatedAt));

  /** A page in English and, when it has one, in Arabic; each lists the other as its translation. */
  const page = (path: string, rest: Omit<MetadataRoute.Sitemap[number], "url">, arabic = true): MetadataRoute.Sitemap => {
    if (!arabic) return [{ url: langUrl("en", path), ...rest }];
    const { languages } = alternates("en", path);
    return (["en", "ar"] as const).map((lang) => ({ url: langUrl(lang, path), ...rest, alternates: { languages } }));
  };

  return [
    ...page("/", { lastModified: latest, changeFrequency: "weekly", priority: 1 }),
    ...page("/about", { lastModified: newest([ABOUT_COPY_UPDATED, aboutSaved]), changeFrequency: "monthly", priority: 0.8 }),
    ...page("/journal", { lastModified: latest, changeFrequency: "weekly", priority: 0.8 }),
    ...page("/contact", { changeFrequency: "yearly", priority: 0.5 }),
    ...(legalComplete ? ["/privacy", "/terms"] : []).flatMap((path) => page(path, { changeFrequency: "yearly", priority: 0.3 })),
    ...(products.length ? page("/shop", { lastModified: newest(products.map((p) => p.updatedAt)), changeFrequency: "weekly", priority: 0.9 }) : []),
    ...products.flatMap((p) => page(`/shop/${p.slug}`, { lastModified: p.updatedAt, changeFrequency: "weekly", priority: 0.8 })),
    ...posts.flatMap((p) => page(`/journal/${p.slug}`, { lastModified: p.updatedAt, changeFrequency: "monthly", priority: 0.6 }, p.hasArabic)),
  ];
}
