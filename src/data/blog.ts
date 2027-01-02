// Blog posts, stored in easytive.blog_posts (one row per post). Cover images
// are objects in the storage bucket; a post keeps the object key and the site
// serves it at /media/<key>.
//
// Deleting is a soft delete: the row's is_active goes false and every read
// here only sees active rows. Nothing is removed from the database or the
// bucket, so a deleted post (and its cover) can be brought back.
//
// Reads are cached under the "blog" tag; every admin save calls
// updateTag("blog") so the blog and the admin list are fresh straight away.
// Writes check the session themselves, so no code path can change a post
// without a signed-in account.

import { cacheLife, cacheTag } from "next/cache";
import type { Lang } from "@/i18n/config";
import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { pageOf, skipped, type Asked, type Page } from "../../server/src/shared/pages";

/** The parts of a post that have an Arabic version. "" (or no paragraphs) when not written yet. */
export type ArabicText = {
  title: string;
  subtitle: string;
  subtitleNote: string;
  tag: string;
  author: string;
  authorQualifications: string;
  authorRegistration: string;
  body: string[];
  reviewNote: string;
};

export type BlogPost = {
  id: number;
  /** URL part (/journal/<slug>); null for an untitled draft. */
  slug: string | null;
  title: string;
  /** Line under the title ("Common Reasons Explained"), or "". */
  subtitle: string;
  /** Smaller line under the subtitle ("( Doctor-reviewed )"), or "". */
  subtitleNote: string;
  tag: string;
  author: string;
  /** First line under the author's name ("MBBS, MD (Pathology),"), or "". */
  authorQualifications: string;
  /** Second line under it ("Reg. No. 37061, Delhi Medical Council"), or "". */
  authorRegistration: string;
  /** /media path of the author's photo, or null (the article then shows a plain avatar). */
  authorPhoto: string | null;
  /** "YYYY-MM-DD", or "" when no date is set. For the admin's date input. */
  publishedOn: string;
  /** The date as readers see it: "12 Oct 2026". */
  date: string;
  /** When the post was last saved, as an ISO timestamp (for search engines). */
  updatedAt: string;
  body: string[];
  /** Note after the article ("Medically reviewed by …"), lines kept, or "". */
  reviewNote: string;
  /** /media path of the cover image, or null. */
  cover: string | null;
  coverAlt: string;
  /** The Arabic version as saved, for the admin form. */
  arabic: ArabicText;
  /** True when the Arabic version is complete enough (title and text) to be on the Arabic site. */
  hasArabic: boolean;
};

export type BlogPostRow = {
  id: string; // bigint comes back as a string
  slug: string | null;
  title: string;
  subtitle: string;
  subtitle_note: string;
  tag: string;
  author: string;
  author_qualifications: string;
  author_registration: string;
  author_photo_key: string | null;
  published_on: string | null;
  updated_at: string;
  body: string;
  review_note: string;
  cover_key: string | null;
  cover_alt: string;
  title_ar: string;
  subtitle_ar: string;
  subtitle_note_ar: string;
  tag_ar: string;
  author_ar: string;
  author_qualifications_ar: string;
  author_registration_ar: string;
  body_ar: string;
  review_note_ar: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** "2026-10-12" → "12 Oct 2026", or "12 أكتوبر 2026" in Arabic. */
export function formatPostDate(iso: string | null, lang: Lang = "en"): string {
  const m = iso && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]} ${(lang === "ar" ? MONTHS_AR : MONTHS)[Number(m[2]) - 1]} ${m[1]}` : "";
}

/** Paragraphs → admin textarea text (blank line between), and back. */
export const bodyToText = (body: string[]) => body.join("\n\n");
export const textToBody = (text: string) =>
  text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.replace(/\s*\r?\n\s*/g, " ").trim())
    .filter(Boolean);

export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "article"
  );
}

/** House style is "Dr" without a dot ("Dr. Venya Sharma" → "Dr Venya Sharma"). */
const houseTitle = (name: string) => name.replace(/^Dr\.\s*/, "Dr ");

function toPost(r: BlogPostRow): BlogPost {
  return {
    id: Number(r.id),
    slug: r.slug,
    title: r.title,
    subtitle: r.subtitle,
    subtitleNote: r.subtitle_note,
    tag: r.tag,
    author: houseTitle(r.author),
    authorQualifications: r.author_qualifications,
    authorRegistration: r.author_registration,
    authorPhoto: r.author_photo_key ? `/media/${r.author_photo_key}` : null,
    publishedOn: r.published_on ?? "",
    date: formatPostDate(r.published_on),
    updatedAt: r.updated_at,
    body: textToBody(r.body),
    reviewNote: r.review_note,
    cover: r.cover_key ? `/media/${r.cover_key}` : null,
    coverAlt: r.cover_alt || r.title,
    arabic: {
      title: r.title_ar,
      subtitle: r.subtitle_ar,
      subtitleNote: r.subtitle_note_ar,
      tag: r.tag_ar,
      author: r.author_ar,
      authorQualifications: r.author_qualifications_ar,
      authorRegistration: r.author_registration_ar,
      body: textToBody(r.body_ar),
      reviewNote: r.review_note_ar,
    },
    hasArabic: Boolean(r.title_ar && r.body_ar),
  };
}

export type PublishedPost = BlogPost & { slug: string };

/** A post as readers of `lang` see it. One without an Arabic version stays in English: check `hasArabic`. */
function inLang(p: BlogPost, lang: Lang): BlogPost {
  if (lang === "en" || !p.hasArabic) return p;
  const { arabic: a } = p;
  return {
    ...p,
    ...a,
    // A doctor's name and credentials are never left blank.
    author: a.author || p.author,
    authorQualifications: a.authorQualifications || p.authorQualifications,
    authorRegistration: a.authorRegistration || p.authorRegistration,
    date: formatPostDate(p.publishedOn, lang),
    coverAlt: a.title,
  };
}

/** How many posts a list shows at first, and loads on each scroll. */
export const PAGE_SIZE = 9;
export const MAX_PAGE = 90;

// Lists page by the last post seen (keyset paging), not by an offset, so
// page 12 is as quick as page 1. A cursor is that post's sort key:
// "<date>_<id>", with "infinity" standing in for an undated draft (drafts
// sort first).
const CURSOR = /^(\d{4}-\d{2}-\d{2}|infinity)_(\d{1,18})$/;

/** A well-formed cursor whose date is a real calendar date (else Postgres would throw). */
export function isCursor(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = CURSOR.exec(value);
  if (!m) return false;
  if (m[1] === "infinity") return true;
  const d = new Date(`${m[1]}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(m[1]);
}

/**
 * Page size from a caller (the load-more actions are callable by anyone):
 * rounded up to a whole number of pages and capped, so junk input can't
 * break the query or spread the cache over countless keys.
 */
function pageLimit(limit: unknown): number {
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 1) return PAGE_SIZE;
  return Math.min(MAX_PAGE, Math.ceil(limit / PAGE_SIZE) * PAGE_SIZE);
}

/** Every column a BlogPostRow has. */
const postColumns = () => db()`
  id, slug, title, subtitle, subtitle_note, tag, author, author_qualifications, author_registration, author_photo_key, published_on::text as published_on,
  to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at,
  body, review_note, cover_key, cover_alt,
  title_ar, subtitle_ar, subtitle_note_ar, tag_ar, author_ar, author_qualifications_ar, author_registration_ar, body_ar, review_note_ar
`;

/** Published posts in a language: every post in English, only the translated ones in Arabic. The same test as `hasArabic`. */
const published = (lang: Lang) => (lang === "ar" ? db()`and slug is not null and title_ar <> '' and body_ar <> ''` : db()`and slug is not null`);

export type PostPage<T extends BlogPost = BlogPost> = { posts: T[]; next: string | null };

/** One page of what readers see (posts with a title), newest first. */
export async function getPublicPage(lang: Lang, cursor: string | null, limit: number = PAGE_SIZE): Promise<PostPage<PublishedPost>> {
  return (await postsPage(lang, cursor, pageLimit(limit))) as PostPage<PublishedPost>;
}

/** One numbered page of every post, untitled drafts first, then newest first. For the admin. */
export async function getAdminPage(asked: Asked): Promise<{ posts: BlogPost[] } & Page> {
  "use cache";
  cacheLife("hours");
  cacheTag("blog");
  const { live, drafts } = await getPostCounts();
  const page = pageOf(live + drafts, asked);
  const rows = await db()<BlogPostRow[]>`
    select ${postColumns()}
    from easytive.blog_posts
    where is_active
    order by coalesce(published_on, 'infinity'::date) desc, id desc
    limit ${page.size} offset ${skipped(page)}
  `;
  return { posts: rows.map(toPost), ...page };
}

async function postsPage(lang: Lang, cursor: string | null, limit: number): Promise<PostPage> {
  "use cache";
  cacheLife("hours");
  cacheTag("blog");
  const sql = db();
  const size = Math.min(Math.max(1, Math.floor(limit)), MAX_PAGE);
  const at = cursor ? CURSOR.exec(cursor) : null;
  const rows = await sql<BlogPostRow[]>`
    select ${postColumns()}
    from easytive.blog_posts
    where is_active
      ${published(lang)}
      ${at ? sql`and (coalesce(published_on, 'infinity'::date), id) < (${at[1]}::date, ${at[2]}::bigint)` : sql``}
    order by coalesce(published_on, 'infinity'::date) desc, id desc
    limit ${size + 1}
  `;
  const page = rows.slice(0, size);
  const last = page[page.length - 1];
  return {
    posts: page.map((r) => inLang(toPost(r), lang)),
    next: rows.length > size && last ? `${last.published_on ?? "infinity"}_${last.id}` : null,
  };
}

/** One published post by its address. In Arabic, a post that isn't translated comes back in English (`hasArabic` false). */
export async function getPostBySlug(lang: Lang, slug: string): Promise<PublishedPost | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("blog");
  const [row] = await db()<BlogPostRow[]>`
    select ${postColumns()}
    from easytive.blog_posts
    where is_active and slug = ${slug}
  `;
  return row ? (inLang(toPost(row), lang) as PublishedPost) : undefined;
}

/** Every published post's address in a language (for prerendering /journal/<slug>). */
export async function getPublishedSlugs(lang: Lang): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("blog");
  const rows = await db()<{ slug: string }[]>`select slug from easytive.blog_posts where is_active ${published(lang)}`;
  return rows.map((r) => r.slug);
}

/** Every published post's address and last save, newest first (for the sitemap). */
export async function getSitemapPosts(): Promise<{ slug: string; updatedAt: string; hasArabic: boolean }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("blog");
  const rows = await db()<{ slug: string; updated_at: string; has_arabic: boolean }[]>`
    select slug, title_ar <> '' and body_ar <> '' as has_arabic, to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
    from easytive.blog_posts
    where is_active and slug is not null
    order by coalesce(published_on, 'infinity'::date) desc, id desc
  `;
  return rows.map((r) => ({ slug: r.slug, updatedAt: r.updated_at, hasArabic: r.has_arabic }));
}

/** How many posts are live and how many are untitled drafts. */
export async function getPostCounts(): Promise<{ live: number; drafts: number }> {
  "use cache";
  cacheLife("hours");
  cacheTag("blog");
  const [row] = await db()<{ live: number; drafts: number }[]>`
    select count(*) filter (where slug is not null)::int as live, count(*) filter (where slug is null)::int as drafts
    from easytive.blog_posts
    where is_active
  `;
  return row;
}

// ---- Writes (admin only) -----------------------------------------------------

export type PostInput = {
  title: string;
  subtitle: string;
  subtitleNote: string;
  tag: string;
  author: string;
  authorQualifications: string;
  authorRegistration: string;
  publishedOn: string; // "YYYY-MM-DD" or ""
  body: string[];
  reviewNote: string;
  arabic: ArabicText;
  /** New cover object key, or undefined to keep the current one. */
  coverKey?: string;
  /** New author photo key, or undefined to keep the current one. */
  authorPhotoKey?: string;
  /** Clear the author photo (ignored when a new one is given). */
  removeAuthorPhoto?: boolean;
};

/** A slug for `title` that no other post uses: "title", else "title-2", "title-3"… */
async function freeSlug(title: string, id: number): Promise<string> {
  const base = slugify(title);
  const taken = new Set(
    (
      await db()<{ slug: string }[]>`
        select slug from easytive.blog_posts
        where is_active and id <> ${id} and (slug = ${base} or slug like ${base + "-%"})
      `
    ).map((r) => r.slug),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Adds a complete post and returns its slug. */
export async function createPost(input: PostInput & { coverKey: string }): Promise<string> {
  const user = await requireOwner();
  const slug = await freeSlug(input.title, 0);
  const ar = input.arabic;
  const [row] = await db()<{ slug: string }[]>`
    insert into easytive.blog_posts (slug, title, subtitle, subtitle_note, tag, author, author_qualifications, author_registration, author_photo_key, published_on, body, review_note, cover_key, cover_alt,
      title_ar, subtitle_ar, subtitle_note_ar, tag_ar, author_ar, author_qualifications_ar, author_registration_ar, body_ar, review_note_ar, updated_by)
    values (${slug}, ${input.title}, ${input.subtitle}, ${input.subtitleNote}, ${input.tag}, ${input.author}, ${input.authorQualifications}, ${input.authorRegistration}, ${input.authorPhotoKey ?? null}, ${input.publishedOn}, ${input.body.join("\n\n")}, ${input.reviewNote}, ${input.coverKey}, ${input.title},
      ${ar.title}, ${ar.subtitle}, ${ar.subtitleNote}, ${ar.tag}, ${ar.author}, ${ar.authorQualifications}, ${ar.authorRegistration}, ${ar.body.join("\n\n")}, ${ar.reviewNote}, ${user.id})
    returning slug
  `;
  return row.slug;
}

/**
 * Saves a post. Returns its slug and the one it had before (they differ when
 * the title changed), or null if the post is gone (deleted meanwhile).
 */
export async function updatePost(id: number, input: PostInput): Promise<{ slug: string; oldSlug: string } | null> {
  const user = await requireOwner();
  const slug = input.title ? await freeSlug(input.title, id) : null;
  const ar = input.arabic;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.publishedOn) ? input.publishedOn : null;
  const [row] = await db()<{ slug: string; oldSlug: string }[]>`
    with old as (select slug from easytive.blog_posts where id = ${id} and is_active)
    update easytive.blog_posts p set
      slug = ${slug},
      title = ${input.title},
      subtitle = ${input.subtitle},
      subtitle_note = ${input.subtitleNote},
      tag = ${input.tag},
      author = ${input.author},
      author_qualifications = ${input.authorQualifications},
      author_registration = ${input.authorRegistration},
      author_photo_key = coalesce(${input.authorPhotoKey ?? null}, case when ${input.removeAuthorPhoto === true} then null else p.author_photo_key end),
      published_on = ${date},
      body = ${input.body.join("\n\n")},
      review_note = ${input.reviewNote},
      cover_key = coalesce(${input.coverKey ?? null}, p.cover_key),
      cover_alt = ${input.title},
      title_ar = ${ar.title},
      subtitle_ar = ${ar.subtitle},
      subtitle_note_ar = ${ar.subtitleNote},
      tag_ar = ${ar.tag},
      author_ar = ${ar.author},
      author_qualifications_ar = ${ar.authorQualifications},
      author_registration_ar = ${ar.authorRegistration},
      body_ar = ${ar.body.join("\n\n")},
      review_note_ar = ${ar.reviewNote},
      updated_at = now(),
      updated_by = ${user.id}
    where p.id = ${id} and p.is_active
    returning p.slug, (select slug from old) as "oldSlug"
  `;
  return row ?? null;
}

/** True if the post already has a cover image. */
export async function hasCover(id: number): Promise<boolean> {
  const [row] = await db()`select 1 from easytive.blog_posts where id = ${id} and is_active and cover_key is not null`;
  return Boolean(row);
}

/**
 * Soft-deletes a post: it disappears from the blog and the admin, but the row
 * and its cover stay. Returns the slug it had, or null if it was already gone.
 */
export async function deletePost(id: number): Promise<string | null> {
  const user = await requireOwner();
  const [row] = await db()<{ slug: string }[]>`
    update easytive.blog_posts
    set is_active = false, updated_at = now(), updated_by = ${user.id}
    where id = ${id} and is_active
    returning slug
  `;
  return row?.slug ?? null;
}

/** When the blog last changed, and who changed it. For the dashboard. */
export async function lastBlogEdit(): Promise<{ at: Date; email: string | null } | null> {
  const [row] = await db()<{ at: Date; email: string | null }[]>`
    select p.updated_at as at, u.email
    from easytive.blog_posts p
    left join easytive.admin_users u on u.id = p.updated_by
    where p.is_active
    order by p.updated_at desc
    limit 1
  `;
  return row ?? null;
}
