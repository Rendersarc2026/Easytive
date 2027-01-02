import { after } from "next/server";
import { langUrl } from "./site";

// IndexNow (indexnow.org): tells Bing, Yandex, Seznam and others that a page
// changed, so they recrawl it within minutes instead of waiting for the
// sitemap. Google doesn't take part.
//
// INDEXNOW_KEY is any 8–128 character string of letters, digits and dashes
// (e.g. `openssl rand -hex 16`). It's public: /indexnow-key.txt serves it so
// the search engines can check that pings really come from this site.

const KEY_FORMAT = /^[a-zA-Z0-9-]{8,128}$/;

/** The IndexNow key, or null when it isn't set (or isn't valid). */
export function indexNowKey(): string | null {
  const key = process.env.INDEXNOW_KEY?.trim();
  return key && KEY_FORMAT.test(key) ? key : null;
}

/**
 * Reports changed (or removed) site paths after the response is sent, so the
 * admin never waits on it and a failed ping can't break a save. Does nothing
 * without a key or on a local dev address. `arabic` also reports the Arabic pages.
 */
export function pingIndexNow(paths: string[], { arabic = false } = {}) {
  const key = indexNowKey();
  if (!key) return;
  const urls = [...new Set([...paths.map((p) => langUrl("en", p)), ...(arabic ? paths.map((p) => langUrl("ar", p)) : [])])];

  // One request per address of the site: IndexNow only accepts a host's own pages.
  for (const [origin, urlList] of Map.groupBy(urls, (url) => new URL(url).origin)) {
    if (!origin.startsWith("https://")) continue;
    after(async () => {
      try {
        const res = await fetch("https://api.indexnow.org/indexnow", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ host: new URL(origin).host, key, keyLocation: `${origin}/indexnow-key.txt`, urlList }),
          signal: AbortSignal.timeout(10_000),
        });
        // 200 = submitted, 202 = accepted while the key is still being checked.
        if (!res.ok) console.warn(`IndexNow ping failed: HTTP ${res.status}`);
      } catch (err) {
        console.warn("IndexNow ping failed:", err instanceof Error ? err.message : err);
      }
    });
  }
}
