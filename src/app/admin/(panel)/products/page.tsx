import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listProducts, stockAlerts } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { formatPaise } from "@/lib/catalogue";
import { SHOP_ENABLED } from "@/lib/shop";
import { StockCount } from "./product-form";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage() {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const products = await listProducts();
  const alerts = stockAlerts(products);
  return (
    <>
      <header className="bp-head">
        <div>
          <h1>Products</h1>
          <p className="bp-count">
            {products.filter((p) => p.isLive).length} of {products.length} showing in the <a href="/shop" target="_blank" rel="noreferrer">shop</a>
          </p>
        </div>
        <Link className="a-btn small" href="/admin/products/new" prefetch={false}>
          Add product
        </Link>
      </header>
      {alerts.length > 0 && (
        <div className="pa-alert">
          <strong>Restock soon</strong>
          <ul>
            {alerts.map((a) => (
              <li key={`${a.product} ${a.pack}`}>
                {a.product}, {a.pack}: {a.stock === 0 ? "sold out" : `${a.stock} left`}
              </li>
            ))}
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
                  <td>{p.category.name}</td>
                  <td>
                    {p.variants.map((v) => (
                      <div className="pa-line" key={v.id}>
                        <span>{v.name}</span>
                        <span>{formatPaise(v.pricePaise)}</span>
                        <StockCount stock={v.stock} lowStockAt={v.lowStockAt} />
                      </div>
                    ))}
                  </td>
                  <td>{p.isLive ? "Showing" : "Hidden"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
