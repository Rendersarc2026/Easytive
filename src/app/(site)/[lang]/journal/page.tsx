import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Emphasis } from "@/components/Emphasis";
import { linkBrand } from "@/components/HomeLink";
import { Footer } from "@/components/sections/Footer";
import { InfiniteMore } from "@/components/InfiniteMore";
import { PostCard } from "@/components/PostCard";
import { getPublicPage, PAGE_SIZE, type PublishedPost } from "@/data/blog";
import { breadcrumb, journalRef, publisher, schemaGraph, websiteRef } from "@/lib/schema";
import { getDict } from "@/i18n";
import type { Lang } from "@/i18n/config";
import { currentDict } from "@/i18n/server";
import { absoluteUrl, alternates, jsonLd, LANGUAGE_TAG, langUrl, siteOpenGraph } from "@/lib/site";
import { loadMorePostsAction } from "./load-more";

// Pre-launch blog listing; each card opens its article at /journal/<slug>.
// Posts come from easytive.blog_posts (data/blog); covers from the bucket.
// The first 9 render here; the rest load 9 at a time as the reader scrolls.
export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  return {
    title: t.journal.title,
    alternates: alternates(lang, "/journal"),
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, "/journal") },
    description: t.journal.description,
  };
}

// The journal and the articles the page first shows (more load on scroll).
function journalJsonLd(lang: Lang, posts: PublishedPost[]) {
  const journal = journalRef(lang);
  return schemaGraph(
    {
      ...journal,
      description: getDict(lang).journal.description,
      inLanguage: LANGUAGE_TAG[lang],
      isPartOf: websiteRef(lang),
      publisher,
      blogPost: posts.map((p) => {
        const url = langUrl(lang, `/journal/${p.slug}`);
        return {
          "@type": "BlogPosting",
          "@id": `${url}#article`,
          headline: p.title,
          url,
          image: p.cover ? absoluteUrl(p.cover) : undefined,
          datePublished: p.publishedOn || undefined,
          dateModified: p.updatedAt,
          author: p.author ? { "@type": "Person", name: p.author } : undefined,
        };
      }),
    },
    breadcrumb(lang, { name: journal.name }),
  );
}

export default async function BlogPage() {
  const { lang, t } = await currentDict();
  const page = await getPublicPage(lang, null);
  const { more, loading, failed, retry } = t.journal;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(journalJsonLd(lang, page.posts))} />
      <Header />
      <main>
        <section className="journal bloglist" aria-labelledby="blog-title">
          <div className="wrap">
            <div className="shead">
              <h1 id="blog-title">
                <Emphasis text={t.journal.heading} />
              </h1>
              <div className="r">
                <p>{linkBrand(t.journal.intro)}</p>
              </div>
            </div>
            <div className="posts">
              {page.posts.map((p, i) => (
                <PostCard key={p.slug} lang={lang} post={p} position={i} />
              ))}
              {page.posts.length === 0 && <p className="posts-empty">{t.journal.empty}</p>}
              <InfiniteMore next={page.next} loadAction={loadMorePostsAction.bind(null, lang)} pageSize={PAGE_SIZE} text={{ more, loading, failed, retry }} />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
