// Serves uploaded images and the hero videos from the private storage bucket
// (see src/lib/media.ts). Only paths in the exact upload format are looked up,
// and each object is immutable, so browsers and the CDN may keep it for a year.
// Range requests are passed through: Safari only plays a video when the server
// answers them with 206 Partial Content.
//
// Photos also come resized: ?w=<width> gives a WebP (what next/image asks for, see
// src/lib/image-loader.ts) and ?w=<width>&f=jpg a JPEG (share cards). The CDN keeps
// each size, so the resizing only runs on the first request for it.

import { contentTypeOf, getObject, mediaKey, resizeImage } from "@/lib/media";
import { resizeWidth } from "@/lib/media-path";

const CACHE_FOREVER = "public, max-age=31536000, immutable";
const PASS_HEADERS = ["Content-Length", "Content-Range", "ETag", "Last-Modified"];

export async function GET(req: Request, ctx: RouteContext<"/media/[...key]">): Promise<Response> {
  const { key: parts } = await ctx.params;
  const key = mediaKey(`/media/${parts.join("/")}`);
  if (!key) return new Response("Not found", { status: 404 });

  const query = new URL(req.url).searchParams;
  const w = query.get("w");
  if (w !== null) return resized(key, w, query.get("f") === "jpg" ? "jpg" : "webp");

  const range = req.headers.get("range");
  const res = await getObject(key, range);
  if (res.status === 404 || res.status === 400) return new Response("Not found", { status: 404 });
  if (res.status === 416) {
    return new Response(null, { status: 416, headers: { "Content-Range": res.headers.get("Content-Range") ?? "bytes */*" } });
  }
  if (!res.ok || !res.body) return new Response("Unavailable", { status: 502 });

  const headers = new Headers({
    "Content-Type": contentTypeOf(key),
    "Cache-Control": CACHE_FOREVER,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  });
  for (const h of PASS_HEADERS) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { status: res.status === 206 ? 206 : 200, headers });
}

async function resized(key: string, w: string, format: "webp" | "jpg"): Promise<Response> {
  const width = resizeWidth(w);
  if (!width || key.endsWith(".mp4")) return new Response("Not found", { status: 404 });

  const res = await getObject(key);
  if (res.status === 404 || res.status === 400) return new Response("Not found", { status: 404 });
  if (!res.ok) return new Response("Unavailable", { status: 502 });

  return new Response(await resizeImage(await res.arrayBuffer(), width, format), {
    headers: {
      "Content-Type": format === "jpg" ? "image/jpeg" : "image/webp",
      "Cache-Control": CACHE_FOREVER,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
