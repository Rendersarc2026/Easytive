// Asks nginx for every size of every photo on the site, so each one is resized and
// cached before a visitor needs it: the first request for a size has to fetch the
// original from the storage bucket and resize it (0.3-1.5 s). Run by
// deploy/systemd/easytive-warm-images.timer, which also picks up new journal posts.
// Sizes already in the cache cost almost nothing.

const SITE = process.env.SITE_URL?.replace(/\/+$/, "");
if (!SITE) throw new Error("SITE_URL is not set.");

const get = (url, method = "GET") => fetch(url, { method, signal: AbortSignal.timeout(60_000) });
const text = async (url) => {
  const res = await get(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
};

const pages = [...(await text(`${SITE}/sitemap.xml`)).matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => m[1])
  .filter((url) => url.startsWith(SITE)); // the Arabic pages on easytive.ae show the same photos
const photos = new Set();
const queries = new Set(); // every "?w=…" the pages use
let failed = 0;

for (const page of pages) {
  try {
    const html = (await text(page)).replaceAll("&amp;", "&");
    for (const [, path, query] of html.matchAll(/(\/media\/uploads\/\d{4}\/[0-9a-f-]{36}\.(?:jpg|png|webp|avif))(\?w=\d+(?:&f=jpg)?)?/g)) {
      photos.add(path);
      if (query) queries.add(query);
    }
  } catch (err) {
    failed++;
    console.error("page failed:", err.message);
  }
}

// One at a time: the server has a single CPU, and visitors come first.
let prepared = 0;
let ready = 0;
for (const path of photos) {
  for (const query of queries) {
    const start = performance.now();
    try {
      const res = await get(SITE + path + query, "HEAD");
      if (!res.ok) throw new Error(`${res.status} ${path}${query}`);
      if (performance.now() - start > 100) prepared++;
      else ready++;
    } catch (err) {
      failed++;
      console.error("photo failed:", err.message);
    }
  }
}

console.log(`${pages.length} pages, ${photos.size} photos, ${queries.size} sizes: ${ready} already cached, ${prepared} prepared, ${failed} failed`);
if (failed) process.exitCode = 1;
