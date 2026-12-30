import { getInvoice } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";

// The invoice PDF, fetched from the store API with the admin's session.
export async function GET(_req: Request, { params }: RouteContext<"/admin/orders/[id]/invoice">) {
  await requireUser();
  const invoice = SHOP_ENABLED ? await getInvoice((await params).id) : null;
  if (!invoice) return new Response("Not found", { status: 404 });
  return new Response(invoice.body, {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": invoice.headers.get("Content-Disposition") ?? "attachment", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
