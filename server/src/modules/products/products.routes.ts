import { Router } from "express";
import type { Db } from "../../db.js";
import { adminId } from "../../middleware/admin-session.js";
import { endpoint } from "../../middleware/validate.js";
import { idParams, imageBody, productBody, slugParams, stockBody } from "./products.schema.js";
import * as products from "./products.service.js";

export function productRoutes(db: Db): Router {
  const router = Router();
  router.get("/", endpoint({}, async (_input, _req, res) => void res.json({ products: await products.listPublic(db) })));
  router.get("/:slug", endpoint({ params: slugParams }, async ({ params }, _req, res) => void res.json({ product: await products.getPublic(db, params.slug) })));
  return router;
}

/** Mounted behind requireAdmin. */
export function adminProductRoutes(db: Db): Router {
  const router = Router();
  router.get("/products", endpoint({}, async (_input, _req, res) => void res.json({ products: await products.listAll(db) })));
  router.get("/products/:id", endpoint({ params: idParams }, async ({ params }, _req, res) => void res.json({ product: await products.getOne(db, params.id) })));
  router.post(
    "/products",
    endpoint({ body: productBody }, async ({ body }, _req, res) => void res.status(201).json({ product: await products.createProduct(db, body, adminId(res)) })),
  );
  router.put(
    "/products/:id",
    endpoint({ params: idParams, body: productBody }, async ({ params, body }, _req, res) => void res.json({ product: await products.updateProduct(db, params.id, body, adminId(res)) })),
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
  router.get("/products/:id/stock", endpoint({ params: idParams }, async ({ params }, _req, res) => void res.json({ movements: await products.listStockChanges(db, params.id) })));
  router.post(
    "/variants/:id/stock",
    endpoint({ params: idParams, body: stockBody }, async ({ params, body }, _req, res) => void res.json({ stock: await products.changeStock(db, params.id, body, adminId(res)) })),
  );
  return router;
}
