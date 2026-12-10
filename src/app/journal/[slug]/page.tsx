import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense } from "react";
import { linkBrand } from "@/components/HomeLink";
import { Header } from "@/components/Header";
import { Arrow } from "@/components/icons";
import { PageLoader } from "@/components/PageLoader";
import { Footer } from "@/components/sections/Footer";
import { getPostBySlug, getPublicPage, getPublishedSlugs, type PublishedPost } from "@/data/blog";
import { breadcrumb, journalRef, publisher, schemaGraph } from "@/lib/schema";
import { absoluteUrl, excerpt, jsonLd, SHARE_IMAGE, shareImageUrl, SITE_LANGUAGE, SITE_NAME } from "@/lib/site";
import { PostCard } from "../post-card";

// Article page: grey title block over the photo on the left (sticky on desktop),
// author + body on the right. Stacks title → photo → text on phones.
// The slug is URL data, so the article streams inside <Suspense>; the header,
// footer and a loading spinner show instantly on navigation.

const findArticle = getPostBySlug;

// Cache Components needs at least one param at build time, even if the admin
// has removed every article (that page then 404s).
export async function generateStaticParams() {
  const slugs = await getPublishedSlugs();
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: "article" }];
}

export async function generateMetadata({ params }: PageProps<"/journal/[slug]">): Promise<Metadata> {
  const a = await findArticle((await params).slug);
  if (!a) return {};
  const description = a.body[0] ? excerpt(a.body[0]) : undefined;
  const images = a.cover ? [{ url: shareImageUrl(a.cover), alt: a.coverAlt || a.title }] : [SHARE_IMAGE];
  return {
    title: a.title,
    description,
    alternates: { canonical: `/journal/${a.slug}` },
    authors: a.author ? [{ name: a.author }] : undefined,
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      title: a.title,
      description,
      url: `/journal/${a.slug}`,
      publishedTime: a.publishedOn || undefined,
      modifiedTime: a.updatedAt,
      authors: a.author ? [a.author] : undefined,
      section: a.tag || undefined,
      images,
    },
    twitter: { card: "summary_large_image", site: "@easytivehealth", title: a.title, description, images },
  };
}

// A closing "Medically reviewed by …" paragraph typed into the post goes
// below the separator line, like the Review note field.
function splitReview(a: PublishedPost): { body: string[]; reviewNote: string } {
  const last = a.body[a.body.length - 1];
  if (!a.reviewNote && last && /^medically reviewed\b/i.test(last)) return { body: a.body.slice(0, -1), reviewNote: last };
  return { body: a.body, reviewNote: a.reviewNote };
}

// BlogPosting structured data: lets search engines show the headline, date,
// author and photo in results. The breadcrumb (Home › Journal › article)
// replaces the bare URL under the result.
function articleJsonLd(a: PublishedPost) {
  const url = absoluteUrl(`/journal/${a.slug}`);
  // The author's credentials (E-E-A-T for health content): degrees as the
  // name suffix, registration as the description.
  const author = a.author
    ? {
        "@type": "Person",
        name: a.author,
        honorificSuffix: a.authorQualifications.replace(/[,\s]+$/, "") || undefined,
        description: a.authorRegistration || undefined,
        image: a.authorPhoto ? absoluteUrl(a.authorPhoto) : undefined,
      }
    : undefined;
  const reviewed = Boolean(splitReview(a).reviewNote);
  const posting = {
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: a.title,
    description: a.body[0] ? excerpt(a.body[0]) : undefined,
    url,
    mainEntityOfPage: url,
    image: a.cover ? absoluteUrl(a.cover) : undefined,
    datePublished: a.publishedOn || undefined,
    dateModified: a.updatedAt,
    author,
    articleSection: a.tag || undefined,
    inLanguage: SITE_LANGUAGE,
    isPartOf: journalRef,
    publisher,
  };
  const crumbs = breadcrumb({ name: journalRef.name, path: "/journal" }, { name: a.title });
  // "Medically reviewed by …": the page was reviewed by the author.
  const page = reviewed && author ? { "@type": "MedicalWebPage", "@id": url, url, name: a.title, reviewedBy: author, lastReviewed: a.publishedOn || undefined } : null;
  return page ? schemaGraph(posting, page, crumbs) : schemaGraph(posting, crumbs);
}

export default function ArticlePage({ params }: PageProps<"/journal/[slug]">) {
  return (
    <>
      <Header />
      <main>
        <Suspense fallback={<PageLoader />}>
          <Article params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

// Same grid as the article, minus the content: holds the layout while it loads.
// Keeps hyphenated words ("D-Mannose") on one line in the big title.
function keepHyphens(text: string) {
  return text.split(/(\S*\w-\w\S*)/).map((part, i) => (i % 2 ? <span className="nowrap" key={i}>{part}</span> : <Fragment key={i}>{linkBrand(part)}</Fragment>));
}

// *word* in the post body renders bold (the admin types it in plain text);
// a paragraph that is all *...* becomes a heading.
function withBold(text: string) {
  return text.split(/\*([^*\n]+)\*/).map((part, i) => (i % 2 ? <strong key={i}>{linkBrand(part)}</strong> : <Fragment key={i}>{linkBrand(part)}</Fragment>));
}

const sameTopic = (p: PublishedPost, a: PublishedPost) => !!a.tag && p.tag.trim().toLowerCase() === a.tag.trim().toLowerCase();

async function Article({ params }: { params: PageProps<"/journal/[slug]">["params"] }) {
  const a = await findArticle((await params).slug);
  if (!a) notFound();

  const { body, reviewNote } = splitReview(a);
  // Read next: articles on the same topic (tag) first, then the latest.
  // Stable sort, so each group stays newest first.
  const others = (await getPublicPage(null)).posts
    .filter((p) => p.slug !== a.slug)
    .sort((x, y) => Number(sameTopic(y, a)) - Number(sameTopic(x, a)))
    .slice(0, 2);

  // Last word in italics, like the site's other headings ("you *today*?").
  const cut = a.title.lastIndexOf(" ");
  const lead = cut > 0 ? a.title.slice(0, cut + 1) : "";
  const last = cut > 0 ? a.title.slice(cut + 1) : a.title;

  return (
    <article className="article">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(articleJsonLd(a))} />
      <div className="art-l">
        <header className="art-head">
          {a.tag && <span className="label">{linkBrand(a.tag)}</span>}
          <h1>
            {keepHyphens(lead)}
            <em>{keepHyphens(last)}</em>
          </h1>
          {(a.subtitle || a.subtitleNote) && (
            <p className="art-sub">
              {a.subtitle && <span>{linkBrand(a.subtitle)}</span>}
              {a.subtitleNote && <span className="note">{linkBrand(a.subtitleNote)}</span>}
            </p>
          )}
        </header>
        <div className="art-ph">{a.cover && <Image src={a.cover} alt={a.coverAlt} fill preload sizes="(min-width: 900px) 52vw, 100vw" />}</div>
      </div>

      <div className="art-r">
        <div className="art-by">
          {a.authorPhoto ? (
            <Image className="av" src={a.authorPhoto} alt={a.author} width={100} height={100} sizes="50px" />
          ) : (
            <svg className="av" viewBox="0 0 100 100" aria-hidden="true">
              <clipPath id="av-clip">
                <circle cx="50" cy="50" r="50" />
              </clipPath>
              <g clipPath="url(#av-clip)">
                <circle cx="50" cy="40" r="38" />
                <path d="M0 100V84C0 74 22 68 50 68s50 6 50 16v16z" />
              </g>
            </svg>
          )}
          <div>
            <b>{linkBrand(a.author)}</b>
            {a.authorQualifications && <span>{linkBrand(a.authorQualifications)}</span>}
            {a.authorRegistration && <span>{linkBrand(a.authorRegistration)}</span>}
          </div>
        </div>
        <div className="art-body">
          {body.map((p, i) => {
            // A paragraph that is only *text* (or *text*:) is a section heading.
            const heading = /^\*([^*\n]+?):?\*:?$/.exec(p.trim());
            return heading ? <h2 key={i}>{linkBrand(heading[1])}</h2> : <p key={i}>{withBold(p)}</p>;
          })}
        </div>
        <hr className="art-rule" />
        {reviewNote && <p className="art-review">{linkBrand(reviewNote)}</p>}
        {others.length > 0 && (
          <nav className="art-next" aria-labelledby="art-next-title">
            <h2 id="art-next-title" className="label">
              Read next
            </h2>
            <div className="posts">
              {others.map((p) => (
                <PostCard key={p.slug} post={p} heading="h3" sizes="(min-width: 900px) 22vw, 45vw" />
              ))}
            </div>
          </nav>
        )}
        <Link className="link art-back" href="/journal">
          All articles <Arrow />
        </Link>
      </div>
    </article>
  );
}
