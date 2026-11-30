import Image from "next/image";
import Link from "next/link";
import type { PublishedPost } from "@/data/blog";

/** A post in a grid: /journal (first page and each page loaded on scroll), the home page and "Read next". */
export function PostCard({ post: a, heading: Heading = "h2", sizes = "(min-width: 860px) 33vw, 100vw" }: { post: PublishedPost; heading?: "h2" | "h3"; sizes?: string }) {
  return (
    <Link className="post" href={`/journal/${a.slug}`}>
      <div className="ph">{a.cover && <Image src={a.cover} alt={a.coverAlt} fill sizes={sizes} />}</div>
      {a.tag && <span className="label">{a.tag}</span>}
      <Heading>{a.title}</Heading>
      <span className="by">{[a.author, a.date].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}
