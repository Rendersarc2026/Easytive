import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listProducts } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const categories = [...new Set((await listProducts()).map((p) => p.category.name))];
  return (
    <>
      <h1>Add product</h1>
      <p className="a-lede">Photos and stock come next, once it is saved.</p>
      <ProductForm categories={categories} />
    </>
  );
}
