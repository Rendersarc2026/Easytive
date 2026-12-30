import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { adminId } from "../../middleware/admin-session.js";
import { endpoint, pageQuery } from "../../middleware/validate.js";
import { idParams, imageBody, productBody, shopQuery, slugParams, stockBody } from "./products.schema.js";
import * as products from "./products.service.js";

export function productRoutes(db: Db): Router {
  const router = Router();
  router.get("/", endpoint({ query: shopQuery }, async ({ query }, _req, res) => void res.json(await products.listPublic(db, query))));
  router.get("/:slug", endpoint({ params: slugParams }, async ({ params }, _req, res) => void res.json({ product: await products.getPublic(db, params.slug) })));
  return router;
}

/** Lists about the shop that aren't products themselves. */
export function catalogueRoutes(db: Db): Router {
  const router = Router();
  router.get("/categories", endpoint({}, async (_input, _req, res) => void res.json({ categories: await products.publicCategories(db) })));
  router.get("/sitemap", endpoint({}, async (_input, _req, res) => void res.json({ products: await products.sitemapProducts(db) })));
  return router;
}

/** Mounted behind requireAdmin. */
export function adminProductRoutes(db: Db): Router {
  const router = Router();
  router.get("/products", endpoint({ query: pageQuery }, async ({ query }, _req, res) => void res.json(await products.listPage(db, query))));
  router.get("/categories", endpoint({}, async (_input, _req, res) => void res.json({ categories: await products.categoryNames(db) })));
  router.get("/products/:id", endpoint({ params: idParams }, async ({ params }, _req, res) => void res.json({ product: await products.getOne(db, params.id) })));
  router.post(
    "/products",
    endpoint({ body: productBody }, async ({ body }, _req, res) => void res.status(201).json({ product: await products.createProduct(db, body, adminId(res)) })),
  );
  router.put(
    "/products/:id",
    endpoint({ params: idParams, body: productBody }, async ({ params, body }, _req, res) => void res.json({ product: await products.updateProduct(db, params.id, body, adminId(res)) })),
  );
  router.put(
    "/products/:id/live",
    endpoint({ params: idParams, body: z.object({ isLive: z.boolean() }) }, async ({ params, body }, _req, res) => {
      await products.setLive(db, params.id, body.isLive, adminId(res));
      res.status(204).end();
    }),
  );
  router.delete(
    "/products/:id",
    endpoint({ params: idParams }, async ({ params }, _req, res) => {
      await products.deleteProduct(db, params.id, adminId(res));
      res.status(204).end();
    }),
  );
  router.post(
    "/products/:id/images",
    endpoint({ params: idParams, body: imageBody }, async ({ params, body }, _req, res) => void res.status(201).json({ image: await products.addImage(db, params.id, body) })),
  );
  router.delete(
    "/images/:id",
    endpoint({ params: idParams }, async ({ params }, _req, res) => {
      await products.deleteImage(db, params.id);
      res.status(204).end();
    }),
  );
  router.get("/products/:id/stock", endpoint({ params: idParams, query: pageQuery }, async ({ params, query }, _req, res) => void res.json(await products.listStockChanges(db, params.id, query))));
  router.post(
    "/variants/:id/stock",
    endpoint({ params: idParams, body: stockBody }, async ({ params, body }, _req, res) => void res.json({ stock: await products.changeStock(db, params.id, body, adminId(res)) })),
  );
  return router;
}
