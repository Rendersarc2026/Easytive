import { Router } from "express";
import type { Db } from "../../db.js";
import { shopperOf, type Shopper } from "../../middleware/shopper.js";
import { endpoint } from "../../middleware/validate.js";
import { viewCart } from "../cart/cart.service.js";
import { viewWishlist } from "../wishlist/wishlist.js";

/** All a page needs to know about its visitor. A guest's wishlist is null: their browser has it. */
export async function viewMe(db: Db, shopper: Shopper) {
  const { customer } = shopper;
  const [cart, wishlist] = await Promise.all([viewCart(db, shopper), customer ? viewWishlist(db, customer.id) : null]);
  return { customer: customer && { email: customer.email, name: customer.name }, cart, wishlist };
}

export function meRoutes(db: Db): Router {
  const router = Router();
  router.get("/", endpoint({}, async (_input, _req, res) => void res.json(await viewMe(db, shopperOf(res)))));
  return router;
}
