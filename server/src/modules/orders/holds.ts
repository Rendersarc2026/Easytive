import type { Prisma } from "../../generated/prisma/client.js";
import { issueInvoice } from "../invoices/invoices.service.js";
import { queue } from "./queue.js";

// The three things that can happen to an order's stock: taken, given back, or
// sold. Each runs inside the caller's transaction, with the order's row locked.
// Locks are always taken in the same order (order, packs by id, coupon), so two
// transactions can wait for each other but never deadlock.

export type Tx = Prisma.TransactionClient;
export type Line = { variantId: string; quantity: number };

/** Statuses of an order that is paid for, or accepted for cash, and not cancelled. */
export const STANDING = ["confirmed", "packed", "shipped", "delivered"];

export const orderCode = (number: number) => `ET${number}`;

export const lockPacks = (tx: Tx, ids: string[]) => tx.$queryRaw`select 1 from shop.product_variant where id = any(${ids}::uuid[]) order by id for update`;

/** Locks an order for the rest of the transaction and reads it as it is now. */
export async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`select 1 from shop."order" where id = ${id}::uuid for update`;
  return tx.order.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { position: "asc" } } } });
}
export type LockedOrder = Awaited<ReturnType<typeof lockOrder>>;

export const note = (tx: Tx, orderId: string, type: string, detail = "", actorId: string | null = null) => tx.orderEvent.create({ data: { orderId, type, detail, actorId } });

/** Takes every line out of stock, or none and returns false. Lock the packs first. */
export async function takeStock(tx: Tx, lines: Line[], orderNumber: number): Promise<boolean> {
  const packs = await tx.productVariant.findMany({ where: { id: { in: lines.map((l) => l.variantId) } }, select: { id: true, stock: true } });
  const stock = new Map(packs.map((p) => [p.id, p.stock]));
  if (lines.some((l) => (stock.get(l.variantId) ?? 0) < l.quantity)) return false;
  for (const l of lines) await move(tx, l.variantId, -l.quantity, "ordered", orderNumber);
  return true;
}

async function move(tx: Tx, variantId: string, delta: number, reason: "ordered" | "released" | "returned", orderNumber: number) {
  const { stock } = await tx.productVariant.update({ where: { id: variantId }, data: { stock: { increment: delta } }, select: { stock: true } });
  await tx.stockMovement.create({ data: { variantId, delta, stockAfter: stock, reason, note: `Order ${orderCode(orderNumber)}` } });
}

type Ending = { as: "expired" | "cancelled"; actorId: string | null };

/** Lets an order go, unpaid or cancelled by staff: stock and coupon are free again. */
export async function release(tx: Tx, order: LockedOrder, why: string, { as, actorId }: Ending = { as: "expired", actorId: null }): Promise<void> {
  await lockPacks(tx, order.items.map((i) => i.variantId));
  for (const i of order.items) await move(tx, i.variantId, i.quantity, "released", order.number);
  await tx.couponRedemption.updateMany({ where: { orderId: order.id }, data: { isActive: false } });
  await tx.order.update({ where: { id: order.id }, data: { status: as, holdsStock: false, holdExpiresAt: null } });
  await note(tx, order.id, as, why, actorId);
}

/** Goods that came back after delivery and can be sold again. */
export async function restock(tx: Tx, order: LockedOrder): Promise<void> {
  await lockPacks(tx, order.items.map((i) => i.variantId));
  for (const i of order.items) await move(tx, i.variantId, i.quantity, "returned", order.number);
}

/** Its stock is taken and its payment (if online) is in: the order stands. */
export async function confirm(tx: Tx, order: LockedOrder, paymentStatus: "paid" | "unpaid"): Promise<void> {
  await tx.order.update({ where: { id: order.id }, data: { status: "confirmed", paymentStatus, holdsStock: true, holdExpiresAt: null, confirmedAt: new Date() } });
  await note(tx, order.id, "confirmed");
  await queue(tx, order.id, "confirmed");
  // Takes what was bought out of the bag, and leaves anything added since.
  for (const { variantId, quantity } of order.items) {
    await tx.$executeRaw`
      update shop.cart_item set is_active = quantity > ${quantity}::int, quantity = case when quantity > ${quantity}::int then quantity - ${quantity}::int else quantity end, updated_at = now()
      where cart_id = ${order.cartId}::uuid and variant_id = ${variantId}::uuid and is_active`;
  }
  await issueInvoice(tx, order);
}
