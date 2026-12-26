import assert from "node:assert/strict";
import { test } from "node:test";
import { parseArticle } from "./parse-article.mjs";

const page = ({ by = "<span>MBBS, MD,</span><span>Reg. No. 1</span>", suffix = "MBBS, MD", registration = "Reg. No. 1", label = '<span class="label">Kidney</span>' } = {}) => `
<html><article class="article"><script type="application/ld+json">${JSON.stringify({
  "@graph": [
    {
      "@type": "BlogPosting",
      headline: "Is D-Mannose safe & <useful>?",
      image: "https://www.easytive.com/media/uploads/2026/e1833224-15a4-48ba-9d8c-889b77c22c2a.png",
      datePublished: "2026-12-17",
      dateModified: "2026-12-19T09:31:57Z",
      author: { name: "Dr A", honorificSuffix: suffix, description: registration, image: "https://www.easytive.com/media/uploads/2026/b5b5efc9-1382-4efb-8c6a-8ad0bbe4925d.jpg" },
    },
  ],
}).replace(/</g, "\\u003c")}</script>
<div class="art-l"><header class="art-head">${label}<h1>x</h1><p class="art-sub"><span>Here’s why</span><span class="note">( Doctor-reviewed )</span></p></header>
<div class="art-ph"><img alt="A cup &amp; saucer" src="/x"/></div></div>
<div class="art-r"><div class="art-by"><img alt="Dr A" class="av"/><div><b>Dr A</b>${by}</div></div>
<div class="art-body"><p>One &lt; two, it&#x27;s <strong>key</strong>. <a class="home-link" href="/">Easytive</a> says.</p><h2>A heading</h2><p>Last<!-- --> one.</p></div>
<hr class="art-rule"/><p class="art-review">Medically reviewed by Dr A.</p><nav class="art-next"><p>Not this</p></nav></div></article></html>`;

test("reads every field of an article page", () => {
  assert.deepEqual(parseArticle(page()), {
    title: "Is D-Mannose safe & <useful>?",
    subtitle: "Here’s why",
    subtitle_note: "( Doctor-reviewed )",
    tag: "Kidney",
    author: "Dr A",
    author_qualifications: "MBBS, MD,",
    author_registration: "Reg. No. 1",
    author_photo_key: "uploads/2026/b5b5efc9-1382-4efb-8c6a-8ad0bbe4925d.jpg",
    published_on: "2026-12-17",
    updated_at: "2026-12-19T09:31:57Z",
    body: "One < two, it's *key*. Easytive says.\n\n*A heading*\n\nLast one.",
    review_note: "Medically reviewed by Dr A.",
    cover_key: "uploads/2026/e1833224-15a4-48ba-9d8c-889b77c22c2a.png",
    cover_alt: "A cup & saucer",
  });
});

test("a lone line under the author goes to the right field", () => {
  const post = parseArticle(page({ by: "<span>Reg. No. 1</span>", suffix: null, label: "" }));
  assert.equal(post.author_registration, "Reg. No. 1");
  assert.equal(post.author_qualifications, "");
  assert.equal(post.tag, "");
});

test("a page without an article is refused, not half-imported", () => {
  assert.throws(() => parseArticle("<html>Loading</html>"), /no article/i);
});
