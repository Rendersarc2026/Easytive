import { createHash } from "node:crypto";
import type { Logger } from "pino";
import type { Db } from "../../db.js";
import { newToken } from "../../lib/tokens.js";
import { rupees } from "../../lib/rupees.js";
import { ApiError } from "../../middleware/errors.js";
import type { Shopper } from "../../middleware/shopper.js";
import type { PaymentProvider } from "../../providers/razorpay.js";
import { rememberAddress, type DeliveryAddress } from "../addresses/addresses.js";
import { findCart, viewCart } from "../cart/cart.service.js";
import { isBlocked } from "../customers/blocks.js";
import { confirm, lockOrder, lockPacks, note, orderCode, release, STANDING, takeStock, type Tx } from "../orders/holds.js";
import { readSettings, type Settings } from "../settings/settings.service.js";
import { applyCoupon, lockCoupon, UNKNOWN_COUPON } from "./coupons.js";
import { shareDiscount, totals, type Method, type Totals } from "./totals.js";

const MINUTE = 60_000;
export const HOLD_MS = 15 * MINUTE;
/** An order with less time than this left is replaced, not paid for again. */
const ENOUGH_MS = 5 * MINUTE;

type View = Awaited<ReturnType<typeof viewCart>>;

function codProblem({ cod }: Settings, totalPaise: number): string | null {
  if (!cod.enabled) return "Cash on delivery is not available.";
  return totalPaise > cod.maxOrderPaise ? `Cash on delivery is for orders up to ${rupees(cod.maxOrderPaise)}.` : null;
}
const NOT_SERVED = "We don’t deliver to this PIN code yet.";

// ---- What it would cost ----------------------------------------------------------

export type QuoteInput = { method: Method; couponCode: string; pincode: string };

export async function quote(db: Db, provider: PaymentProvider | null, shopper: Shopper, { method, couponCode, pincode }: QuoteInput, tooManyCodes = false) {
  const [cart, settings] = await Promise.all([viewCart(db, shopper), readSettings(db)]);
  let coupon: { code: string; problem: string | null } | null = null;
  let unknownCode = false;
  let discountPaise = 0;
  if (couponCode && tooManyCodes) coupon = { code: couponCode, problem: "Too many wrong codes. Wait 15 minutes, then try again." };
  else if (couponCode && cart.count) {
    try {
      const used = await applyCoupon(db, couponCode, cart.subtotalPaise, shopper.customer?.email ?? null, findCart(shopper));
      discountPaise = used.discountPaise;
      coupon = { code: used.code, problem: null };
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      coupon = { code: couponCode, problem: err.message };
      unknownCode = err.code === UNKNOWN_COUPON;
    }
  }
  const cost = (m: Method) => totals({ subtotalPaise: cart.subtotalPaise, discountPaise, method: m, ...settings });
  const answer = {
    cart,
    totals: cost(method),
    coupon,
    pinProblem: pincode && settings.delivery.blockedPincodes.includes(pincode) ? NOT_SERVED : null,
    methods: { razorpay: { problem: provider ? null : "Paying online is not available right now." }, cod: { offered: settings.cod.enabled, feePaise: settings.cod.feePaise, problem: codProblem(settings, cost("cod").totalPaise) } },
  };
  return { answer, unknownCode };
}

// ---- Placing it ------------------------------------------------------------------

export type OrderInput = { email: string; address: DeliveryAddress; saveAddress: boolean; method: Method; couponCode: string; expectedTotalPaise: number; expectedCount: number; requestId: string };
type Placed = { id: string; number: number; accessKey: string; totalPaise: number; status: string; holdExpiresAt: Date | null };

const changed = (message: string) => new ApiError(409, "bag_changed", message);

/** What can be bought, which is what the page shows. It must be as much as the shopper saw. */
function linesOf(cart: View, expectedCount: number) {
  if (!cart.items.length) throw new ApiError(409, "bag_empty", "Your bag is empty.");
  if (!cart.count || cart.count !== expectedCount) throw changed("Something in your bag has changed or run low. Check your order, then try again.");
  return cart.items.filter((i) => i.quantity > 0).map(({ variantId, quantity, pricePaise }) => ({ variantId, quantity, pricePaise }));
}

async function placeInDatabase(db: Db, shopper: Shopper, input: OrderInput, email: string): Promise<Placed> {
  return db.$transaction(
    async (tx) => {
      const where = findCart(shopper);
      const found = where && (await tx.cart.findFirst({ where, select: { id: true } }));
      if (!found) throw new ApiError(409, "bag_empty", "Your bag is empty.");
      const cartId = found.id;
      // One order at a time per bag, so a double click finds the first one's order.
      await tx.$queryRaw`select 1 from shop.cart where id = ${cartId}::uuid for update`;

      // Asked again because the answer got lost: it is confirmed already, and the bag is empty.
      const done = await tx.order.findFirst({ where: { cartId, requestId: input.requestId, status: { in: STANDING } } });
      if (done) return done;
      if (await isBlocked(tx, email)) throw new ApiError(403, "blocked", "We can’t take an order for this email address. Please contact us if you think this is a mistake.");

      const waiting = await tx.order.findFirst({ where: { cartId, status: "pending" }, select: { id: true } });
      const locked = waiting && (await lockOrder(tx, waiting.id));
      const previous = locked?.status === "pending" ? locked : null;
      const [cart, settings] = [await viewCart(tx, shopper), await readSettings(tx)];
      const lines = linesOf(cart, input.expectedCount);
      const { address, method, couponCode, expectedTotalPaise } = input;
      const fingerprint = createHash("sha256").update(JSON.stringify([email, shopper.customer?.id, address, method, couponCode, expectedTotalPaise, lines])).digest("hex");
      if (previous?.fingerprint === fingerprint && previous.holdExpiresAt!.getTime() - Date.now() > ENOUGH_MS) return previous;

      await lockPacks(tx, [...lines, ...(previous?.items ?? [])].map((l) => l.variantId));
      if (previous) await release(tx, previous, "Replaced by a newer order from the same bag");

      if (settings.delivery.blockedPincodes.includes(address.pincode)) throw new ApiError(409, "not_served", NOT_SERVED);
      if (couponCode) await lockCoupon(tx, couponCode);
      const coupon = couponCode ? await applyCoupon(tx, couponCode, cart.subtotalPaise, email) : null;
      const cost: Totals = totals({ subtotalPaise: cart.subtotalPaise, discountPaise: coupon?.discountPaise ?? 0, method, ...settings });
      if (cost.totalPaise !== expectedTotalPaise) throw new ApiError(409, "total_changed", `The total is now ${rupees(cost.totalPaise)}. Check it, then try again.`);
      const problem = method === "cod" && codProblem(settings, cost.totalPaise);
      if (problem) throw new ApiError(409, "method_unavailable", problem);

      const packs = new Map((await tx.productVariant.findMany({ where: { id: { in: lines.map((l) => l.variantId) } }, include: { product: true } })).map((v) => [v.id, v]));
      const shares = shareDiscount(lines.map((l) => l.pricePaise * l.quantity), cost.discountPaise);
      const { id, number } = await tx.order.create({
        data: {
          accessKey: newToken(),
          customerId: shopper.customer?.id ?? null,
          cartId,
          fingerprint,
          requestId: input.requestId,
          method,
          email,
          ...address,
          ...cost,
          holdExpiresAt: new Date(Date.now() + HOLD_MS),
          items: {
            create: lines.map((l, position) => {
              const { product: p, ...v } = packs.get(l.variantId)!;
              return { variantId: v.id, position, name: p.name, packName: v.name, sku: v.sku, hsnCode: p.hsnCode, gstPercent: p.gstPercent, isSample: p.isSample, quantity: l.quantity, unitPricePaise: l.pricePaise, discountPaise: shares[position]! };
            }),
          },
          ...(coupon && { redemption: { create: { couponId: coupon.id, email } } }),
          ...(method === "razorpay" && { payments: { create: { provider: "razorpay", amountPaise: cost.totalPaise } } }),
        },
        select: { id: true, number: true },
      });
      if (!(await takeStock(tx, lines, number))) throw changed("Something in your bag has just sold out. Check your bag, then try again.");
      // The bag keeps the smaller number it showed, so nothing is left over once this is paid.
      for (const l of cart.items.filter((i) => i.quantity > 0 && i.quantity < i.wanted)) {
        await tx.cartItem.update({ where: { cartId_variantId: { cartId, variantId: l.variantId } }, data: { quantity: l.quantity } });
      }
      await note(tx, id, "placed");
      const order = await lockOrder(tx, id);
      // Nothing to wait for with cash on delivery.
      if (method === "cod") await confirm(tx, order, "unpaid");
      return method === "cod" ? { ...order, status: "confirmed", holdExpiresAt: null } : order;
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
}

/** Makes the matching order at Razorpay, once. If that can't be done the hold is let go. */
async function providerOrder(db: Db, provider: PaymentProvider, order: Placed): Promise<string> {
  const mine = { orderId: order.id, provider: "razorpay" };
  const { id, providerOrderId } = await db.payment.findFirstOrThrow({ where: mine, orderBy: { id: "asc" }, select: { id: true, providerOrderId: true } });
  if (providerOrderId) return providerOrderId;
  const made = await provider.createOrder({ amountPaise: order.totalPaise, receipt: orderCode(order.number) });
  // Of two clicks at once, both use whichever was written first.
  await db.payment.updateMany({ where: { id, providerOrderId: null }, data: { providerOrderId: made } });
  return (await db.payment.findUniqueOrThrow({ where: { id }, select: { providerOrderId: true } })).providerOrderId!;
}

async function letGoUnstarted(tx: Tx, orderId: string) {
  const order = await lockOrder(tx, orderId);
  const started = await tx.payment.count({ where: { orderId, providerOrderId: { not: null } } });
  if (order.status === "pending" && !started) await release(tx, order, "The payment service could not be reached");
}

export async function placeOrder({ db, provider, logger }: { db: Db; provider: PaymentProvider | null; logger: Logger }, shopper: Shopper, input: OrderInput) {
  const email = shopper.customer?.email ?? input.email;
  if (input.method === "razorpay" && !provider) throw new ApiError(409, "method_unavailable", "Paying online is not available right now.");
  const order = await placeInDatabase(db, shopper, input, email);

  if (shopper.customer && input.saveAddress) {
    // The order stands whether or not this works.
    await rememberAddress(db, shopper.customer.id, input.address).catch((err: unknown) => logger.error({ err }, "address not saved"));
  }

  let payment = null;
  if (input.method === "razorpay" && provider && order.status === "pending") {
    try {
      const orderId = await providerOrder(db, provider, order);
      payment = { keyId: provider.keyId, orderId, amountPaise: order.totalPaise, seconds: Math.floor((order.holdExpiresAt!.getTime() - Date.now()) / 1000) };
    } catch (err) {
      logger.error({ err }, "could not start a payment");
      await db.$transaction((tx) => letGoUnstarted(tx, order.id));
      throw new ApiError(502, "payment_unreachable", "We couldn’t reach the payment service. You have not been charged. Please try again.");
    }
  }
  return { order: { id: order.id, key: order.accessKey, number: orderCode(order.number), status: order.status }, payment };
}
