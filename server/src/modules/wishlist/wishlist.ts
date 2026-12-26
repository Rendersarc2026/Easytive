import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { ApiError } from "../../middleware/errors.js";
import { customerOf } from "../../middleware/shopper.js";
import { endpoint } from "../../middleware/validate.js";
import { slugParams } from "../products/products.schema.js";

const live = { isActive: true, isLive: true };

/** Slugs of the products saved, newest first. */
export async function viewWishlist(db: Db, customerId: string): Promise<string[]> {
  const rows = await db.wishlistItem.findMany({ where: { customerId, isActive: true, product: live }, orderBy: [{ createdAt: "desc" }, { productId: "asc" }], select: { product: { select: { slug: true } } } });
  return rows.map((r) => r.product.slug);
}

/** Saves every product found on sale; returns how many were. */
async function save(db: Db, customerId: string, slugs: string[]): Promise<number> {
  const products = await db.product.findMany({ where: { ...live, slug: { in: slugs } }, select: { id: true } });
  for (const { id: productId } of products) {
    await db.$executeRaw`
      insert into shop.wishlist_item as w (customer_id, product_id) values (${customerId}::uuid, ${productId}::uuid)
      on conflict (customer_id, product_id) do update set is_active = true, created_at = case when w.is_active then w.created_at else now() end`;
  }
  return products.length;
}

const manyBody = z.object({ slugs: z.array(slugParams.shape.slug).max(100) });

export function wishlistRoutes(db: Db): Router {
  const router = Router();
  router.post(
    "/",
    endpoint({ body: manyBody }, async ({ body }, _req, res) => {
      const { id } = customerOf(res);
      await save(db, id, body.slugs);
      res.json({ wishlist: await viewWishlist(db, id) });
    }),
  );
  router.put(
    "/:slug",
    endpoint({ params: slugParams }, async ({ params }, _req, res) => {
      const { id } = customerOf(res);
      if (!(await save(db, id, [params.slug]))) throw new ApiError(404, "not_found", "Product not found.");
      res.json({ wishlist: await viewWishlist(db, id) });
    }),
  );
  router.delete(
    "/:slug",
    endpoint({ params: slugParams }, async ({ params }, _req, res) => {
      const { id } = customerOf(res);
      await db.wishlistItem.updateMany({ where: { customerId: id, isActive: true, product: { slug: params.slug } }, data: { isActive: false } });
      res.json({ wishlist: await viewWishlist(db, id) });
    }),
  );
  return router;
}
