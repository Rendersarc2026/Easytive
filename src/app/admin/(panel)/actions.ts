"use server";

// Blog post mutations for the admin. Each one verifies the session, writes
// to easytive.blog_posts (src/data/blog.ts), and expires the "blog" cache tag
// so the blog and this admin show the change immediately. Changed addresses
// are then reported to Bing and other IndexNow engines (lib/indexnow.ts).
//
// Rows are addressed by their database id (a hidden `id` field). A post's
// cover changes only when a new file is uploaded (`upload`), and the author's
// photo when one is sent as `authorPhoto` (or cleared with
// `removeAuthorPhoto`); images go to the storage bucket. Deleting is a soft delete (is_active = false), and
// no image is ever removed from the bucket, so a post can be restored.

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createPost, deletePost, hasCover, textToBody, updatePost } from "@/data/blog";
import { requireOwner } from "@/lib/auth";
import { pingIndexNow } from "@/lib/indexnow";
import { uploadImage, UploadError } from "@/lib/media";
import { hit, limitKey } from "@/lib/rate-limit";

const PAGE = "/admin/blog";

function str(fd: FormData, key: string, max: number): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

function postId(fd: FormData): number | null {
  const id = Number(fd.get("id"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * The bucket key of a freshly uploaded image, or undefined when no file was
 * sent. A rejected upload sends the editor back with ?error=upload-<reason>,
 * which the page explains.
 */
async function uploadedKey(fd: FormData, userId: string, field = "upload"): Promise<string | undefined> {
  const file = fd.get(field);
  if (!(file instanceof File) || file.size === 0) return undefined;
  if (!(await hit(limitKey("upload", userId), 60, 60 * 60)).ok) redirect(`${PAGE}?error=upload-rate`);
  try {
    return await uploadImage(file);
  } catch (err) {
    if (err instanceof UploadError) redirect(`${PAGE}?error=upload-${err.code}`);
    throw err;
  }
}

/** Multi-line text: lines trimmed, blank lines dropped. */
function lines(fd: FormData, key: string, max: number): string {
  return str(fd, key, max)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

function readPost(fd: FormData) {
  return {
    title: str(fd, "title", 200),
    subtitle: str(fd, "subtitle", 200),
    subtitleNote: str(fd, "subtitleNote", 120),
    tag: str(fd, "tag", 80),
    author: str(fd, "author", 120),
    authorQualifications: str(fd, "authorQualifications", 150),
    authorRegistration: str(fd, "authorRegistration", 150),
    publishedOn: str(fd, "date", 10),
    body: textToBody(String(fd.get("body") ?? "").slice(0, 100_000)),
    reviewNote: lines(fd, "reviewNote", 500),
    // Optional: the post stays off the Arabic site until its title and text are both filled in.
    arabic: {
      title: str(fd, "titleAr", 200),
      subtitle: str(fd, "subtitleAr", 200),
      subtitleNote: str(fd, "subtitleNoteAr", 120),
      tag: str(fd, "tagAr", 80),
      author: str(fd, "authorAr", 120),
      authorQualifications: str(fd, "authorQualificationsAr", 150),
      authorRegistration: str(fd, "authorRegistrationAr", 150),
      body: textToBody(String(fd.get("bodyAr") ?? "").slice(0, 100_000)),
      reviewNote: lines(fd, "reviewNoteAr", 500),
    },
  };
}

const inArabic = (p: ReturnType<typeof readPost>) => Boolean(p.arabic.title && p.arabic.body.length > 0);

// Same required fields as the form marks (the browser check can be skipped).
const complete = (p: ReturnType<typeof readPost>) => Boolean(p.title && p.author && /^\d{4}-\d{2}-\d{2}$/.test(p.publishedOn) && p.body.length > 0);
const sentFile = (fd: FormData) => {
  const file = fd.get("upload");
  return file instanceof File && file.size > 0;
};

/** New post, from the "New post" form. Nothing is stored until it's complete. */
export async function createArticle(fd: FormData) {
  const user = await requireOwner();
  const input = readPost(fd);
  // Checked before the upload, so a rejected post leaves nothing in the bucket.
  if (!complete(input) || !sentFile(fd)) redirect(`${PAGE}?error=post-missing`);
  const coverKey = await uploadedKey(fd, user.id);
  if (!coverKey) redirect(`${PAGE}?error=post-missing`);
  const authorPhotoKey = await uploadedKey(fd, user.id, "authorPhoto");
  const slug = await createPost({ ...input, coverKey, authorPhotoKey });
  updateTag("blog");
  pingIndexNow([`/journal/${slug}`, "/journal", "/"], { arabic: inArabic(input) });
}

export async function saveArticle(fd: FormData) {
  const user = await requireOwner();
  const id = postId(fd);
  if (!id) return;
  const input = readPost(fd);
  if (!complete(input) || (!sentFile(fd) && !(await hasCover(id)))) redirect(`${PAGE}?error=post-missing`);
  const coverKey = await uploadedKey(fd, user.id);
  const authorPhotoKey = await uploadedKey(fd, user.id, "authorPhoto");
  const saved = await updatePost(id, { ...input, coverKey, authorPhotoKey, removeAuthorPhoto: fd.get("removeAuthorPhoto") === "on" });
  updateTag("blog");
  // A new title moves the post to a new slug, so the old address is reported too (now a 404).
  if (saved) pingIndexNow([`/journal/${saved.slug}`, `/journal/${saved.oldSlug}`, "/journal", "/"], { arabic: inArabic(input) });
}

export async function deleteArticle(fd: FormData) {
  await requireOwner();
  const id = postId(fd);
  if (!id) return;
  const slug = await deletePost(id);
  updateTag("blog");
  if (slug) pingIndexNow([`/journal/${slug}`, "/journal", "/"]);
}
