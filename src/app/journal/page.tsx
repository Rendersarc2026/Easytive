import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { HomeLink } from "@/components/HomeLink";
import { Footer } from "@/components/sections/Footer";
import { InfiniteMore } from "@/components/InfiniteMore";
import { getPublicPage, PAGE_SIZE, type PublishedPost } from "@/data/blog";
import { breadcrumb, journalRef, publisher, schemaGraph, websiteRef } from "@/lib/schema";
import { absoluteUrl, jsonLd, SITE_LANGUAGE, siteOpenGraph } from "@/lib/site";
import { loadMorePostsAction } from "./load-more";
import { PostCard } from "./post-card";

// Pre-launch blog listing; each card opens its article at /journal/<slug>.
// Posts come from easytive.blog_posts (data/blog); covers from the bucket.
// The first 9 render here; the rest load 9 at a time as the reader scrolls.
const DESCRIPTION = "Everyday urinary health insights from the Easytive Advisory Board, exploring habits, ingredients and movement.";

export const metadata: Metadata = {
  title: "The Easy Journal: bladder and urinary health",
  alternates: { canonical: "/journal" },
  openGraph: { ...siteOpenGraph, url: "/journal" },
  description: DESCRIPTION,
};

// The journal and the articles the page first shows (more load on scroll).
function journalJsonLd(posts: PublishedPost[]) {
  return schemaGraph(
    {
      ...journalRef,
      description: DESCRIPTION,
      inLanguage: SITE_LANGUAGE,
      isPartOf: websiteRef,
      publisher,
      blogPost: posts.map((p) => ({
        "@type": "BlogPosting",
        "@id": `${absoluteUrl(`/journal/${p.slug}`)}#article`,
        headline: p.title,
        url: absoluteUrl(`/journal/${p.slug}`),
        image: p.cover ? absoluteUrl(p.cover) : undefined,
        datePublished: p.publishedOn || undefined,
        dateModified: p.updatedAt,
        author: p.author ? { "@type": "Person", name: p.author } : undefined,
      })),
    },
    breadcrumb({ name: journalRef.name }),
  );
}

export default async function BlogPage() {
  const page = await getPublicPage(null);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(journalJsonLd(page.posts))} />
      <Header />
      <main>
        <section className="journal bloglist" aria-labelledby="blog-title">
          <div className="wrap">
            <div className="shead">
              <h1 id="blog-title">
                The Easy <em>Journal</em>
              </h1>
              <div className="r">
                <p>
                  Urinary wellness is where we begin. Explore doctor-led insights and informed perspectives on the <HomeLink />{" "}
                  blog.
                </p>
              </div>
            </div>
            <div className="posts">
              {page.posts.map((p, i) => (
                <PostCard key={p.slug} post={p} position={i} />
              ))}
              <InfiniteMore next={page.next} loadAction={loadMorePostsAction} pageSize={PAGE_SIZE} label="articles" />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
