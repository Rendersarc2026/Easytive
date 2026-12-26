import type { MetadataRoute } from "next";
import { getSitemapPosts } from "@/data/blog";
import { ABOUT_COPY_UPDATED, legalComplete } from "@/data/site";
import { getProducts } from "@/data/shop";
import { getAboutSavedAt } from "@/data/store";
import { SHOP_ENABLED } from "@/lib/shop";
import { absoluteUrl } from "@/lib/site";

const newest = (dates: (string | undefined)[]) => dates.reduce<string | undefined>((max, d) => (d && (!max || d > max) ? d : max), undefined);

// /sitemap.xml: the public pages plus every published article. Follows the
// blog cache, so a new post shows up here when the admin saves it. An
// article's lastmod is its last save, so edits get recrawled.
// The home page lists the latest articles, so it changes when they do; About
// changes with its copy in data/site.ts or its saved section, whichever is newer.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, aboutSaved] = await Promise.all([getSitemapPosts(), getAboutSavedAt()]);
  // Sample products are kept out of search engines.
  const products = SHOP_ENABLED ? (await getProducts()).filter((p) => !p.isSample) : [];
  const latest = newest(posts.map((p) => p.updatedAt));

  return [
    { url: absoluteUrl("/"), lastModified: latest, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/about"), lastModified: newest([ABOUT_COPY_UPDATED, aboutSaved]), changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/journal"), lastModified: latest, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/contact"), changeFrequency: "yearly", priority: 0.5 },
    ...(legalComplete ? ["/privacy", "/terms"] : []).map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
    ...(products.length ? [{ url: absoluteUrl("/shop"), lastModified: newest(products.map((p) => p.updatedAt)), changeFrequency: "weekly" as const, priority: 0.9 }] : []),
    ...products.map((p) => ({ url: absoluteUrl(`/shop/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...posts.map((p) => ({
      url: absoluteUrl(`/journal/${p.slug}`),
      lastModified: p.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
