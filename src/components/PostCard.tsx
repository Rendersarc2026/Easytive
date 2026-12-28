import Image from "next/image";
import Link from "next/link";
import type { PublishedPost } from "@/data/blog";
import { type Lang, localePath } from "@/i18n/config";

/**
 * A post in a grid: /journal (first page and each page loaded on scroll), the home page and "Read next".
 * `position` is its place in a grid at the top of a page: the first photo is the page's largest paint, so it
 * and the rest of the first row load at once. Without it the photo waits until it is scrolled near.
 */
export function PostCard({
  lang,
  post: a,
  heading: Heading = "h2",
  sizes = "(min-width: 860px) 33vw, 100vw",
  position = Infinity,
}: {
  /** A prop, not read from the page: the load-more action renders cards too. */
  lang: Lang;
  post: PublishedPost;
  heading?: "h2" | "h3";
  sizes?: string;
  position?: number;
}) {
  return (
    <Link className="post" href={localePath(lang, `/journal/${a.slug}`)}>
      <div className="ph">{a.cover && <Image src={a.cover} alt={a.coverAlt} fill sizes={sizes} loading={position < 3 ? "eager" : "lazy"} fetchPriority={position === 0 ? "high" : undefined} />}</div>
      {a.tag && <span className="label">{a.tag}</span>}
      <Heading>{a.title}</Heading>
      <span className="by">{[a.author, a.date].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}
