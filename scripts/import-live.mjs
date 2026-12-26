// Copies the live site's journal, photos and hero videos into local development.
//
//   npm run import:live
//
// Reads only public pages of www.easytive.com: no production login is used, so it
// cannot change the live site. Writes to the local database and to MEDIA_DIR, and
// refuses any other database. Run it again to refresh: an article with the same
// address is replaced, including any local edits to it.

import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertLocalDatabase } from "../server/src/config/local-database.ts";
import { heroVideo } from "../src/data/site.ts";
import { putLocal } from "../src/lib/media-local.ts";
import { mediaKey } from "../src/lib/media-path.ts";
import { parseArticle } from "./parse-article.mjs";

const LIVE = "https://www.easytive.com";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
process.loadEnvFile(path.join(root, ".env"));

const { DATABASE_URL, MEDIA_DIR } = process.env;
if (!DATABASE_URL || !MEDIA_DIR) throw new Error("Set DATABASE_URL and MEDIA_DIR in .env (see .env.example).");
assertLocalDatabase(DATABASE_URL);
const mediaDir = path.resolve(root, MEDIA_DIR);

async function get(url) {
  const res = await fetch(LIVE + url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
}

/** Runs `job` for every item, a few at a time. */
async function each(items, job) {
  const queue = [...items];
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await job(queue.shift()); }));
}

// llms.txt lists every article, newest first.
const slugs = [...new Set([...(await (await get("/llms.txt")).text()).matchAll(/\/journal\/([a-z0-9-]+)\)/g)].map((m) => m[1]))];
if (!slugs.length) throw new Error("No articles found in /llms.txt.");
const posts = new Map();
await each(slugs, async (slug) => {
  try {
    posts.set(slug, parseArticle(await (await get(`/journal/${slug}`)).text()));
  } catch (err) {
    throw new Error(`${slug}: ${err.message}`);
  }
});

const heroKeys = Object.values(heroVideo).flatMap((v) => [mediaKey(v.src), mediaKey(v.poster)]);
const keys = new Set([...heroKeys, ...[...posts.values()].flatMap((p) => [p.cover_key, p.author_photo_key])].filter(Boolean));
let downloaded = 0;
await each(keys, async (key) => {
  if (mediaKey(`/media/${key}`) !== key) throw new Error(`Unexpected media path: ${key}`);
  // Files never change once uploaded, so one we already have is current.
  if (await access(path.join(mediaDir, key)).then(() => true, () => false)) return;
  await putLocal(mediaDir, key, new Uint8Array(await (await get(`/media/${key}`)).arrayBuffer()));
  downloaded += 1;
});

const sql = postgres(DATABASE_URL, { max: 1, ssl: "require", onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    // Oldest first, so posts from the same day keep the live order (it falls back to id).
    for (const slug of slugs.toReversed()) {
      const row = { slug, ...posts.get(slug) };
      await tx`
        insert into easytive.blog_posts ${tx(row)}
        on conflict (slug) where is_active do update set ${tx(row)}
      `;
    }
  });
} finally {
  await sql.end();
}
console.log(`${slugs.length} articles, ${keys.size} media files (${downloaded} new) in ${path.relative(root, mediaDir)}/`);
console.log("Restart `npm run dev` to see them: the journal is cached.");
