// Stand-in for the storage bucket on a developer's machine: with MEDIA_DIR set,
// lib/media.ts keeps files in that folder, so local work never touches the live
// bucket. Answers like S3 does, ranges included. Keys are checked by the callers
// (mediaKey in media-path.ts), so they can't point outside the folder.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const fileOf = (dir: string, key: string) => path.resolve(/*turbopackIgnore: true*/ dir, key);

export async function putLocal(dir: string, key: string, bytes: Uint8Array): Promise<void> {
  const file = fileOf(dir, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

export async function getLocal(dir: string, key: string, range?: string | null): Promise<Response> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await readFile(fileOf(dir, key));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return new Response(null, { status: 404 });
    throw err;
  }

  const size = bytes.length;
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (!asked || (!asked[1] && !asked[2])) return new Response(bytes, { headers: { "Content-Length": String(size) } });

  // "a-b", "a-" (from a on) or "-n" (the last n bytes).
  const start = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
  const end = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(bytes.subarray(start, end + 1), {
    status: 206,
    headers: { "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}` },
  });
}
