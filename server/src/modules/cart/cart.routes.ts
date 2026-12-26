import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { shopperOf, type ShopCookies } from "../../middleware/shopper.js";
import { endpoint } from "../../middleware/validate.js";
import { addItem, MAX_QUANTITY, setQuantity, viewCart } from "./cart.service.js";

const addBody = z.object({ variantId: z.uuid(), quantity: z.number().int().min(1).max(MAX_QUANTITY) });
const lineParams = z.object({ variantId: z.uuid() });
const setBody = z.object({ quantity: z.number().int().min(0).max(MAX_QUANTITY) });

export function cartRoutes(db: Db, cookies: ShopCookies): Router {
  const router = Router();
  router.post(
    "/items",
    endpoint({ body: addBody }, async ({ body }, _req, res) => {
      const shopper = shopperOf(res);
      const token = await addItem(db, shopper, body.variantId, body.quantity);
      const bagToken = token ?? shopper.bagToken;
      // Set again on every addition, so a bag in use doesn't run out of time.
      if (!shopper.customer && bagToken) cookies.setBag(res, bagToken);
      res.json({ cart: await viewCart(db, { ...shopper, bagToken }) });
    }),
  );
  router.put(
    "/items/:variantId",
    endpoint({ params: lineParams, body: setBody }, async ({ params, body }, _req, res) => {
      await setQuantity(db, shopperOf(res), params.variantId, body.quantity);
      res.json({ cart: await viewCart(db, shopperOf(res)) });
    }),
  );
  return router;
}
