import { getSalesFile } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";

// The accountant's file, fetched from the store API with the admin's session.
export async function GET(req: Request) {
  await requireOwner();
  const asked = new URL(req.url).searchParams;
  const file = SHOP_ENABLED ? await getSalesFile({ from: asked.get("from") ?? "", to: asked.get("to") ?? "" }) : null;
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": file.headers.get("Content-Disposition") ?? "attachment", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
