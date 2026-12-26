// Turns a public journal page (src/app/journal/[slug]/page.tsx) back into the
// blog_posts row it was made from. Used by import-live.mjs. It only has to read
// our own markup; if that changes, the checks below fail instead of guessing.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
const decode = (html) =>
  html.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (ENTITIES[name] ?? all),
  );
/** Markup → the plain text the admin typed: *bold*, no other tags. */
const plain = (html) => decode(html.replace(/<!--.*?-->/gs, "").replace(/<\/?strong>/g, "*").replace(/<[^>]+>/g, "")).trim();

const first = (html, pattern) => pattern.exec(html)?.[1];
const mediaKey = (url) => (url ? new URL(url).pathname.replace(/^\/media\//, "") : null);

export function parseArticle(page) {
  const html = first(page, /(<article class="article">.*?<\/article>)/s);
  if (!html) throw new Error("no article in this page");

  const data = JSON.parse(first(html, /<script type="application\/ld\+json">(.*?)<\/script>/s));
  const post = data["@graph"].find((item) => item["@type"] === "BlogPosting");
  const bodyHtml = first(html, /<div class="art-body">(.*?)<\/div>/s);
  if (!post?.headline || !bodyHtml) throw new Error("the article has no title or text");

  const sub = first(html, /<p class="art-sub">(.*?)<\/p>/s) ?? "";
  const byline = [...(first(html, /<div class="art-by">(.*?)<\/div>/s) ?? "").matchAll(/<span>(.*?)<\/span>/gs)].map((m) => plain(m[1]));
  const author = post.author ?? {};
  // The page has the qualifications as typed; the structured data only says which lines exist.
  const qualifications = author.honorificSuffix ? (byline.shift() ?? "") : "";

  return {
    title: post.headline,
    subtitle: plain(first(sub, /<span>(.*?)<\/span>/s) ?? ""),
    subtitle_note: plain(first(sub, /<span class="note">(.*?)<\/span>/s) ?? ""),
    tag: plain(first(html, /<header class="art-head"><span class="label">(.*?)<\/span>/s) ?? ""),
    author: author.name ?? "",
    author_qualifications: qualifications,
    author_registration: byline.shift() ?? "",
    author_photo_key: mediaKey(author.image),
    published_on: post.datePublished ?? null,
    updated_at: post.dateModified,
    body: [...bodyHtml.matchAll(/<(p|h2)>(.*?)<\/\1>/gs)].map(([, tag, text]) => (tag === "h2" ? `*${plain(text)}*` : plain(text))).join("\n\n"),
    review_note: plain(first(html, /<p class="art-review">(.*?)<\/p>/s) ?? ""),
    cover_key: mediaKey(post.image),
    cover_alt: decode(first(html, /<div class="art-ph"><img alt="([^"]*)"/s) ?? ""),
  };
}
