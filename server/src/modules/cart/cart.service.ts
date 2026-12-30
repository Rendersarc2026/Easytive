import type { Db } from "../../db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { hashToken, newToken } from "../../lib/tokens.js";
import { ApiError } from "../../middleware/errors.js";
import type { Shopper } from "../../middleware/shopper.js";
import { availability } from "../products/products.service.js";
import { readSettings } from "../settings/settings.service.js";

type Tx = Prisma.TransactionClient;

/** Most of one pack in a bag. The database checks it too. */
export const MAX_QUANTITY = 10;

export const findCart = ({ customer, bagToken }: Shopper): Prisma.CartWhereInput | null =>
  customer ? { customerId: customer.id, isActive: true } : bagToken ? { tokenHash: hashToken(bagToken), isActive: true } : null;

/** Stock this bag's own unpaid order is holding. It is out of the count, but this shopper can still buy it. */
async function heldBy(db: Db | Tx, cart: Prisma.CartWhereInput | null): Promise<Map<string, number>> {
  const items = cart ? await db.orderItem.findMany({ where: { order: { status: "pending", cart } }, select: { variantId: true, quantity: true } }) : [];
  return new Map(items.map((i) => [i.variantId, i.quantity]));
}

/** The bag as shown: today's prices, and never more than can be bought. */
export async function viewCart(db: Db | Tx, shopper: Shopper) {
  const where = findCart(shopper);
  const [rows, held, { delivery: { freeFromPaise } }] = await Promise.all([
    where
      ? db.cartItem.findMany({
          where: { isActive: true, cart: where },
          orderBy: [{ createdAt: "asc" }, { variantId: "asc" }],
          include: { variant: { include: { product: { include: { images: { where: { isActive: true }, orderBy: [{ position: "asc" }, { id: "asc" }], take: 1 } } } } } },
        })
      : [],
    heldBy(db, where),
    readSettings(db),
  ]);
  const items = rows.map(({ variant: v, quantity: wanted }) => {
    const { product: p } = v;
    const shown = p.isActive && p.isLive;
    const stock = v.stock + (held.get(v.id) ?? 0);
    const max = shown && v.isActive ? Math.min(stock, MAX_QUANTITY) : 0;
    const photo = p.images[0];
    return {
      variantId: v.id,
      slug: shown ? p.slug : null,
      name: p.name,
      descriptor: p.descriptor,
      packName: v.name,
      image: photo ? { src: `/media/${photo.mediaKey}`, alt: photo.alt || p.name } : null,
      pricePaise: v.pricePaise,
      mrpPaise: v.mrpPaise,
      quantity: Math.min(wanted, max),
      wanted,
      max,
      availability: max === 0 ? "sold_out" : availability({ ...v, stock }),
    };
  });
  const subtotalPaise = items.reduce((sum, i) => sum + i.quantity * i.pricePaise, 0);
  return {
    items,
    count: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotalPaise,
    freeDelivery: { fromPaise: freeFromPaise, remainingPaise: Math.max(0, freeFromPaise - subtotalPaise) },
  };
}

/** How many of a pack may be in a bag now. */
async function limitFor(db: Db, shopper: Shopper, variantId: string): Promise<number> {
  const variant = await db.productVariant.findFirst({ where: { id: variantId, isActive: true, product: { isActive: true, isLive: true } }, select: { stock: true } });
  if (!variant) throw new ApiError(404, "not_found", "Pack not found.");
  const stock = variant.stock + ((await heldBy(db, findCart(shopper))).get(variantId) ?? 0);
  if (stock === 0) throw new ApiError(409, "sold_out", "This pack is sold out.");
  return Math.min(stock, MAX_QUANTITY);
}

const overLimit = (limit: number) => new ApiError(409, "quantity_limit", `You can have up to ${limit} of these.`);

async function customerCart(db: Db | Tx, customerId: string): Promise<string> {
  const [cart] = await db.$queryRaw<{ id: string }[]>`
    insert into shop.cart (id, customer_id) values (gen_random_uuid(), ${customerId}::uuid)
    on conflict (customer_id) do update set is_active = true returning id::text`;
  return cart!.id;
}

/** Adds to what is there. Returns a token when this started a new guest bag. */
export async function addItem(db: Db, shopper: Shopper, variantId: string, quantity: number): Promise<string | null> {
  const limit = await limitFor(db, shopper, variantId);
  if (quantity > limit) throw overLimit(limit);

  let token: string | null = null;
  let cartId = shopper.customer ? await customerCart(db, shopper.customer.id) : undefined;
  if (!cartId) {
    const where = findCart(shopper);
    cartId = (where && (await db.cart.findFirst({ where, select: { id: true } })))?.id;
  }
  if (!cartId) {
    // Always a token of our own making: one the browser made up is never taken on.
    token = newToken();
    cartId = (await db.cart.create({ data: { tokenHash: hashToken(token) }, select: { id: true } })).id;
  }
  // One statement, so clicks at the same moment cannot pass the limit together.
  const added = await db.$executeRaw`
    insert into shop.cart_item as i (cart_id, variant_id, quantity) values (${cartId}::uuid, ${variantId}::uuid, ${quantity}::int)
    on conflict (cart_id, variant_id) do update set
      quantity = case when i.is_active then i.quantity else 0 end + excluded.quantity,
      created_at = case when i.is_active then i.created_at else now() end,
      is_active = true, updated_at = now()
    where case when i.is_active then i.quantity else 0 end + excluded.quantity <= ${limit}::int`;
  if (!added) throw overLimit(limit);
  return token;
}

/** Sets the quantity of a line already in the bag; 0 takes it out. */
export async function setQuantity(db: Db, shopper: Shopper, variantId: string, quantity: number): Promise<void> {
  if (quantity > 0) {
    const limit = await limitFor(db, shopper, variantId);
    if (quantity > limit) throw overLimit(limit);
  }
  const cart = findCart(shopper);
  if (cart) await db.cartItem.updateMany({ where: { variantId, isActive: true, cart }, data: quantity > 0 ? { quantity } : { isActive: false } });
}

/** Moves a guest's bag into the customer's. The lock and the closing make it happen once. */
export async function mergeGuestCart(db: Db, bagToken: string, customerId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const [guest] = await tx.$queryRaw<{ id: string }[]>`select id::text from shop.cart where token_hash = ${hashToken(bagToken)} and is_active for update`;
    if (!guest) return;
    const cartId = await customerCart(tx, customerId);
    await tx.$executeRaw`
      insert into shop.cart_item as i (cart_id, variant_id, quantity, created_at)
      select ${cartId}::uuid, variant_id, quantity, created_at from shop.cart_item where cart_id = ${guest.id}::uuid and is_active order by variant_id
      on conflict (cart_id, variant_id) do update set
        quantity = least(${MAX_QUANTITY}::int, case when i.is_active then i.quantity else 0 end + excluded.quantity),
        created_at = case when i.is_active then i.created_at else excluded.created_at end,
        is_active = true, updated_at = now()`;
    // An order being paid for right now goes along, so that paying empties the right bag.
    // The account's bag may have one of its own; that one stays the bag's.
    if (!(await tx.order.findFirst({ where: { cartId, status: "pending" }, select: { id: true } }))) {
      await tx.order.updateMany({ where: { cartId: guest.id, status: "pending" }, data: { cartId } });
    }
    // Closed ones too: if one is paid late, it has to be seen that this bag was ordered again.
    await tx.order.updateMany({ where: { cartId: guest.id, status: "expired" }, data: { cartId } });
    await tx.cart.update({ where: { id: guest.id }, data: { isActive: false } });
  });
}
