import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listProducts } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { askedPage, Pager } from "../pager";
import { RowActions, RowButton, RowLink } from "../row-action";
import { setProductShown } from "../row-actions";
import { StockCount } from "./product-form";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const { products, showing, low, lowTotal, ...page } = await listProducts(askedPage((await searchParams).page));
  return (
    <>
      <header className="bp-head">
        <div>
          <h1>Products</h1>
          <p className="bp-count">
            {showing} of {page.total} showing in the <a href="/shop" target="_blank" rel="noreferrer">shop</a>
          </p>
        </div>
        <Link className="a-btn small" href="/admin/products/new" prefetch={false}>
          Add product
        </Link>
      </header>
      {low.length > 0 && (
        <div className="pa-alert">
          <strong>Restock soon</strong>
          <ul>
            {low.map((a) => (
              <li key={`${a.product} ${a.pack}`}>
                {a.product}, {a.pack}: {a.stock === 0 ? "sold out" : `${a.stock} left`}
              </li>
            ))}
            {lowTotal > low.length && <li>And {lowTotal - low.length} more</li>}
          </ul>
        </div>
      )}
      {products.length === 0 ? (
        <div className="bp-empty">
          <h2>No products yet</h2>
          <p>Add the first one: a name, a category, and a pack with its price.</p>
        </div>
      ) : (
        <div className="pa-tablewrap" tabIndex={0} role="group" aria-label="Products table">
          <table className="pa-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Category</th>
                <th scope="col">Packs, price and stock</th>
                <th scope="col">Shop</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <Link href={`/admin/products/${p.id}`} prefetch={false}>
                      {p.name}
                    </Link>
                    {p.isSample && <small>Sample</small>}
                  </th>
                  <td data-label="Category">{p.category.name}</td>
                  <td data-label="Packs">
                    {p.variants.map((v) => (
                      <div className="pa-line" key={v.id}>
                        <span>{v.name}</span>
                        <span>{formatPaise(v.pricePaise)}</span>
                        <StockCount stock={v.stock} lowStockAt={v.lowStockAt} />
                      </div>
                    ))}
                  </td>
                  <td data-label="Shop">{p.isLive ? "Showing" : "Hidden"}</td>
                  <td>
                    <RowActions>
                      <RowLink icon="edit" label="Edit" of={p.name} href={`/admin/products/${p.id}`} />
                      <RowButton
                        icon={p.isLive ? "hide" : "view"}
                        label={p.isLive ? "Hide from shop" : "Show in shop"}
                        of={p.name}
                        action={setProductShown}
                        fields={{ id: p.id, to: p.isLive ? "off" : "on" }}
                        confirm={
                          p.isLive
                            ? { title: `Hide ${p.name}?`, message: "It leaves the shop, and nobody can buy it. You can show it again later.", mild: true }
                            : { title: `Show ${p.name} in the shop?`, message: "Customers can see it, and buy it while it is in stock.", mild: true }
                        }
                      />
                      {p.isLive && <RowLink icon="shop" label="Open in shop" of={p.name} href={`/shop/${p.slug}`} newTab />}
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager of="products" {...page} link={(n) => `/admin/products?page=${n}`} />
    </>
  );
}
