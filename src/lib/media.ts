// Image uploads (and the hero videos, added with scripts/upload-media.mjs), stored in the Supabase Storage bucket over its S3 API.
//
// The bucket is private. Uploaded images are served by this site at
// /media/<key> (src/app/media/[...key]/route.ts), which fetches them from the
// bucket with the same credentials. Keys are random and objects are never
// overwritten, so those responses can be cached forever.
//
// With MEDIA_DIR set (local development), files live in that folder and the
// bucket is never contacted: see media-local.ts.
//
// Blog posts store the object key ("uploads/2026/<uuid>.jpg"); pages show it
// at /media/<key>.

import { randomUUID } from "node:crypto";
import { AwsClient } from "aws4fetch";
import sharp from "sharp";
import { getLocal, putLocal } from "./media-local";
export { mediaKey } from "./media-path";

/** Largest accepted upload. Keep below serverActions.bodySizeLimit (next.config.ts) and nginx's client_max_body_size. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  mp4: "video/mp4",
} as const;
type Ext = keyof typeof TYPES;

export function contentTypeOf(key: string): string {
  return TYPES[key.slice(key.lastIndexOf(".") + 1) as Ext] ?? "application/octet-stream";
}

function config() {
  const { S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_BUCKET } = process.env;
  if (!S3_ENDPOINT || !S3_REGION || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_BUCKET) {
    throw new Error("S3_* storage settings are missing. Add them to .env.");
  }
  const client = new AwsClient({ accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION, service: "s3" });
  const objectUrl = (key: string) => `${S3_ENDPOINT.replace(/\/$/, "")}/${S3_BUCKET}/${key}`;
  return { client, objectUrl };
}

/** What the file really is, from its first bytes (the browser's type is not trusted). */
function sniff(head: Uint8Array): Ext | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((b, j) => head[i + j] === b);
  const ascii = (i: number, text: string) => at(i, ...[...text].map((c) => c.charCodeAt(0)));
  if (at(0, 0xff, 0xd8, 0xff)) return "jpg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (ascii(4, "ftyp") && (ascii(8, "avif") || ascii(8, "avis"))) return "avif";
  return null;
}

export type UploadProblem = "empty" | "size" | "type" | "store";

/** A rejected upload. `code` goes into the page URL (?error=upload-<code>) so the page can explain it. */
export class UploadError extends Error {
  readonly code: UploadProblem;
  constructor(code: UploadProblem) {
    super(`upload rejected: ${code}`);
    this.code = code;
  }
}

// Largest decoded image accepted (~70 megapixels), so a small file that
// decodes to a huge bitmap (a "decompression bomb") is refused.
const MAX_PIXELS = 70_000_000;

// Longest side kept. Pages never show a photo wider than this, and bigger files
// only slow down the first view and share previews.
const MAX_SIDE = 2000;

/**
 * Re-encode an image so nothing but its pixels (and colour profile) is
 * published. Phone photos carry EXIF: GPS location, device serial, capture
 * time, sometimes the owner's name; served as-is at /media they would leak
 * all of it. The EXIF orientation is applied to the pixels first, so photos
 * stay the right way up. Anything that doesn't decode is rejected.
 */
async function stripMetadata(bytes: Uint8Array, ext: Exclude<Ext, "mp4">): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const img = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" }).autoOrient().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }).keepIccProfile();
    const out =
      ext === "jpg"
        ? img.jpeg({ quality: 90, mozjpeg: true })
        : ext === "png"
          ? img.png()
          : ext === "webp"
            ? img.webp({ quality: 90 })
            : img.avif({ quality: 70, effort: 2 });
    return new Uint8Array(await out.toBuffer());
  } catch {
    throw new UploadError("type");
  }
}

/**
 * Store an uploaded image and return its bucket key. Only JPEG, PNG, WebP
 * and AVIF are accepted, checked from the file's contents, up to 4 MB.
 * Metadata (EXIF/GPS, XMP, IPTC, comments) is stripped before storing.
 */
export async function uploadImage(file: File): Promise<string> {
  if (file.size === 0) throw new UploadError("empty");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("size");
  const raw = new Uint8Array(await file.arrayBuffer());
  const ext = sniff(raw.subarray(0, 16));
  if (!ext || ext === "mp4") throw new UploadError("type");
  const bytes = await stripMetadata(raw, ext);

  const key = `uploads/${new Date().getUTCFullYear()}/${randomUUID()}.${ext}`;
  if (process.env.MEDIA_DIR) {
    await putLocal(process.env.MEDIA_DIR, key, bytes);
    return key;
  }
  const { client, objectUrl } = config();
  const res = await client.fetch(objectUrl(key), {
    method: "PUT",
    body: bytes,
    headers: { "Content-Type": TYPES[ext], "Cache-Control": "public, max-age=31536000, immutable" },
  });
  if (!res.ok) {
    console.error("upload failed:", res.status, (await res.text()).slice(0, 300));
    throw new UploadError("store");
  }
  return key;
}

/**
 * A smaller copy of a stored photo, for the /media route: WebP for pages, or JPEG
 * for share cards, which not every app can show as WebP. Never enlarged.
 */
export async function resizeImage(bytes: ArrayBuffer, width: number, format: "webp" | "jpg"): Promise<Uint8Array<ArrayBuffer>> {
  const img = sharp(bytes, { limitInputPixels: MAX_PIXELS }).resize({ width, withoutEnlargement: true });
  const out = format === "jpg" ? img.flatten({ background: "#fff" }).jpeg({ quality: 75, mozjpeg: true }) : img.webp({ quality: 75 });
  return new Uint8Array(await out.toBuffer());
}

/** Fetch a stored object (for the /media route). `range` is passed on so videos can stream. */
export async function getObject(key: string, range?: string | null): Promise<Response> {
  if (process.env.MEDIA_DIR) return getLocal(process.env.MEDIA_DIR, key, range);
  const { client, objectUrl } = config();
  return client.fetch(objectUrl(key), { method: "GET", headers: range ? { Range: range } : undefined });
}

