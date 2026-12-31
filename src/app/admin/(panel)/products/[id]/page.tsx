import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/app/admin/buttons";
import { getAdminProduct, listCategories, listStockChanges, type StockChange } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";
import type { Page } from "../../../../../../server/src/shared/pages";
import { askedPage, Pager } from "../../pager";
import { removePhoto, removeProduct } from "../actions";
import { PhotoForm, ProductForm, StockForm } from "../product-form";

export const metadata: Metadata = { title: "Edit product" };

export default async function ProductAdminPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const [product, categories, asked] = await Promise.all([getAdminProduct((await params).id), listCategories(), searchParams]);
  if (!product) notFound();
  const { movements, ...page } = await listStockChanges(product.id, askedPage(asked.stock));
  return (
    <>
      <Link className="a-linkbtn" href="/admin/products" prefetch={false}>
        All products
      </Link>
      <header className="bp-head">
        <h1>{product.name}</h1>
        {product.isLive && (
          <a className="a-btn small ghost" href={`/shop/${product.slug}`} target="_blank" rel="noreferrer">
            View in shop
          </a>
        )}
      </header>
      <div className="a-cards">
        <div className="a-card">
          <h2>Stock</h2>
          {product.variants.map((v) => (
            <StockForm key={v.id} variant={v} />
          ))}
          <StockHistory changes={movements} page={page} link={(n) => `/admin/products/${product.id}?stock=${n}`} isOpen={asked.stock !== undefined} />
        </div>
        <div className="a-card">
          <h2>Photos</h2>
          {product.images.length > 0 ? (
            <ul className="pa-photos">
              {product.images.map((i) => (
                <li key={i.id}>
                  <Image src={`/media/${i.mediaKey}`} alt={i.alt} width={128} height={128} sizes="128px" />
                  <form action={removePhoto}>
                    <input type="hidden" name="imageId" value={i.id} />
                    <ConfirmButton title="Remove this photo?" message="It comes off the shop straight away." confirmLabel="Remove" pendingLabel="Removing…" danger>
                      Remove
                    </ConfirmButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-cardhint">No photos yet. The shop shows a drawn jar until you add one.</p>
          )}
          <PhotoForm productId={product.id} />
        </div>
        <div className="a-card">
          <h2>Details</h2>
          {/* Keyed by its packs, so a pack that was just added gets its id before the next save. */}
          <ProductForm key={product.variants.map((v) => v.id).join()} product={product} categories={categories} />
        </div>
        <form action={removeProduct}>
          <input type="hidden" name="id" value={product.id} />
          <ConfirmButton title="Delete this product?" message="It comes off the shop straight away. It is kept in the database, so it can be restored there if needed." confirmLabel="Delete" pendingLabel="Deleting…" danger>
            Delete product
          </ConfirmButton>
        </form>
      </div>
    </>
  );
}

const REASONS: Record<string, string> = { received: "New stock", returned: "Customer return", damaged: "Damaged or expired", correction: "Count corrected", ordered: "Ordered", released: "Order not paid, put back" };
const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

function StockHistory({ changes, page, link, isOpen }: { changes: StockChange[]; page: Page; link: (page: number) => string; isOpen: boolean }) {
  if (changes.length === 0) return null;
  return (
    <details className="pa-history" open={isOpen}>
      <summary>Stock changes</summary>
      <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Stock changes">
        <table className="pa-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Pack</th>
              <th scope="col">Change</th>
              <th scope="col">Left</th>
              <th scope="col">Why</th>
              <th scope="col">By</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((c) => (
              <tr key={c.id}>
                <td data-label="When">{when.format(new Date(c.createdAt))}</td>
                <td data-label="Pack">{c.pack}</td>
                <td data-label="Change">{c.delta > 0 ? `+${c.delta}` : `−${-c.delta}`}</td>
                <td data-label="Left">{c.stockAfter}</td>
                <td data-label="Why">
                  {REASONS[c.reason] ?? c.reason}
                  {c.note && `: ${c.note}`}
                </td>
                <td data-label="By">{c.by ?? "System"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager of="stock changes" {...page} link={link} stay />
    </details>
  );
}
