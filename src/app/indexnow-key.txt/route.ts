import { indexNowKey } from "@/lib/indexnow";

// /indexnow-key.txt: the IndexNow key, which search engines fetch to confirm
// that pings for this site's URLs come from its owner (see lib/indexnow.ts).
export function GET() {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
