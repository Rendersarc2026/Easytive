// Shape of an uploaded image's public path. Kept free of server imports so
// the content store, the /media route, next.config.ts and the next/image loader can
// all share it.

const MEDIA_PATH = /^\/media\/(uploads\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|avif|mp4))$/;

/** True for a path this site serves from the storage bucket. */
export function isMediaPath(ref: string): boolean {
  return MEDIA_PATH.test(ref);
}

/** The bucket key behind a /media path, or null when it isn't one. */
export function mediaKey(path: string): string | null {
  return MEDIA_PATH.exec(path)?.[1] ?? null;
}

/**
 * Widths a photo can be resized to with /media/<key>?w=<width>. next/image builds
 * its srcsets from these (next.config.ts) and the /media route refuses any other,
 * so nobody can make the server produce endless sizes. Uploads are at most 2000px.
 */
export const THUMB_WIDTHS = [64, 128, 256, 384];
export const SCREEN_WIDTHS = [640, 828, 1200, 1600, 2000];

/** The `w` of a /media URL as a number, or null when it isn't an allowed width. */
export function resizeWidth(w: string): number | null {
  return [...THUMB_WIDTHS, ...SCREEN_WIDTHS].find((n) => String(n) === w) ?? null;
}
