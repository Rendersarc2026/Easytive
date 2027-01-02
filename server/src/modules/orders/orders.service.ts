import type { Db } from "../../db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import type { Customer } from "../../middleware/shopper.js";
import { pageOf, skipped, type Asked } from "../../shared/pages.js";
import { readSettings } from "../settings/settings.service.js";
import { orderCode } from "./holds.js";
import { canResend } from "./messages.js";
import { queue } from "./queue.js";
import { whatCanBeAsked } from "./requests.js";

const missing = () => new ApiError(404, "not_found", "Order not found.");
const parts = {
  items: { orderBy: { position: "asc" } },
  redemption: { select: { coupon: { select: { code: true } } } },
  invoice: { select: { number: true, series: true } },
  requests: { where: { isActive: true }, orderBy: { createdAt: "desc" } },
} satisfies Prisma.OrderInclude;
type Row = Prisma.OrderGetPayload<{ include: typeof parts }>;

function view(o: Row) {
  return {
    id: o.id,
    number: orderCode(o.number),
    status: o.status,
    method: o.method,
    paymentStatus: o.paymentStatus,
    createdAt: o.createdAt,
    email: o.email,
    address: { fullName: o.fullName, phone: o.phone, line1: o.line1, line2: o.line2, city: o.city, stateCode: o.stateCode, pincode: o.pincode },
    items: o.items.map((i) => ({ variantId: i.variantId, name: i.name, packName: i.packName, quantity: i.quantity, unitPricePaise: i.unitPricePaise })),
    totals: { subtotalPaise: o.subtotalPaise, discountPaise: o.discountPaise, shippingPaise: o.shippingPaise, codFeePaise: o.codFeePaise, totalPaise: o.totalPaise },
    courier: o.courier,
    trackingNumber: o.trackingNumber,
    requests: o.requests.map((r) => ({ kind: r.kind, status: r.status, reason: r.reason, answer: r.answer, createdAt: r.createdAt })),
    couponCode: o.redemption?.coupon.code ?? null,
    invoice: o.invoice && { number: o.invoice.number, isSample: o.invoice.series === "sample" },
  };
}

/** For whoever holds the order's key, or the account that placed it. Anyone else is told it doesn't exist. */
export async function findOrderId(db: Db, id: string, key: string | null, customer: Customer | null): Promise<string> {
  const allowed = [...(key ? [{ accessKey: key }] : []), ...(customer ? [{ customerId: customer.id }] : [])];
  const order = allowed.length ? await db.order.findFirst({ where: { id, isActive: true, OR: allowed }, select: { id: true } }) : null;
  if (!order) throw missing();
  return order.id;
}

/** For someone who lost their link: emails it to the address the order has. Says nothing about whether there is one. */
export async function findByEmail(db: Db, number: number, email: string): Promise<void> {
  const order = await db.order.findFirst({ where: { number, email, isActive: true, OR: [{ confirmedAt: { not: null } }, { paymentStatus: { not: "unpaid" } }] }, select: { id: true } });
  if (order) await db.$transaction((tx) => queue(tx, order.id, "link"));
}

/** For the customer's own page: also what they can still ask for. */
export async function viewOrder(db: Db, id: string) {
  const [order, settings] = await Promise.all([db.order.findUniqueOrThrow({ where: { id }, include: parts }), readSettings(db)]);
  return { ...view(order), ask: whatCanBeAsked(order, settings) };
}

const MINE = 20;

/** A customer's own, newest first. Ones that were never paid for are left out. */
export async function customerOrders(db: Db, customerId: string, before?: number) {
  const mine: Prisma.OrderWhereInput = { customerId, isActive: true, OR: [{ status: { not: "expired" } }, { paymentStatus: { not: "unpaid" } }] };
  const [rows, total] = await Promise.all([
    db.order.findMany({ where: { ...mine, ...(before && { number: { lt: before } }) }, orderBy: { number: "desc" }, take: MINE + 1, include: parts }),
    db.order.count({ where: mine }),
  ]);
  const shown = rows.slice(0, MINE);
  return { orders: shown.map(view), total, next: rows.length > MINE ? shown.at(-1)!.number : null };
}

// ---- Admin -------------------------------------------------------------------------

export const ORDER_FILTERS = ["confirmed", "packed", "shipped", "delivered", "returned", "pending", "expired", "cancelled", "refund", "request"] as const;
/** A payment to send back, or one the bank didn't take back. */
const UNREFUNDED = ["refund_due", "refund_failed"];
/** Money to send back: a payment through Razorpay, or cash after a return. */
const owed = { OR: [{ payments: { some: { status: { in: UNREFUNDED } } } }, { paymentStatus: "refund_due" }] } satisfies Prisma.OrderWhereInput;
const asking = { requests: { some: { status: "open", isActive: true } } } satisfies Prisma.OrderWhereInput;

/** An order number, a phone number however it is written, or part of a name, email address or tracking number. */
function search(q: string): Prisma.OrderWhereInput {
  const words = q.replace(/\s+/g, " ");
  // Taken literally: % and _ would otherwise stand for anything.
  const contains = { contains: words.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  const number = /^(?:#|ET)?\s?(\d{1,9})$/i.exec(words)?.[1];
  const phone = /^[\d\s+()-]+$/.test(words) ? words.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "") : "";
  return { OR: [{ fullName: contains }, { email: contains }, { trackingNumber: contains }, ...(number ? [{ number: Number(number) }] : []), ...(phone.length >= 4 ? [{ phone: { contains: phone } }] : [])] };
}

/** Newest first, a page at a time. */
export async function listOrders(db: Db, { q, customer, filter, ...asked }: { q?: string | undefined; customer?: string | undefined; filter?: (typeof ORDER_FILTERS)[number] | undefined } & Asked) {
  const where: Prisma.OrderWhereInput = {
    isActive: true,
    ...(filter === "refund" ? owed : filter === "request" ? asking : filter && { status: filter }),
    ...(customer && { email: customer }),
    ...(q && { AND: search(q) }),
  };
  const page = pageOf(await db.order.count({ where }), asked);
  const [rows, refundsDue, toPack, requestsOpen] = await Promise.all([
    db.order.findMany({ where, orderBy: { number: "desc" }, skip: skipped(page), take: page.size, include: { items: { select: { quantity: true } }, payments: { where: { status: { in: UNREFUNDED } }, select: { id: true } }, requests: { where: { status: "open", isActive: true }, select: { kind: true } } } }),
    db.order.count({ where: { isActive: true, ...owed } }),
    db.order.count({ where: { isActive: true, status: "confirmed" } }),
    db.order.count({ where: { isActive: true, ...asking } }),
  ]);
  return {
    orders: rows.map((o) => ({
      id: o.id,
      number: orderCode(o.number),
      createdAt: o.createdAt,
      status: o.status,
      method: o.method,
      paymentStatus: o.paymentStatus,
      refundDue: o.payments.length > 0 || o.paymentStatus === "refund_due",
      requested: o.requests[0]?.kind ?? null,
      fullName: o.fullName,
      city: o.city,
      count: o.items.reduce((sum, i) => sum + i.quantity, 0),
      totalPaise: o.totalPaise,
    })),
    refundsDue,
    toPack,
    requestsOpen,
    ...page,
  };
}

export async function adminOrder(db: Db, id: string) {
  const order = await db.order.findFirst({
    where: { id, isActive: true },
    include: { ...parts, events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, payments: { orderBy: { id: "asc" } }, messages: { where: { isActive: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  if (!order) throw missing();
  const actors = [...new Set(order.events.flatMap((e) => e.actorId ?? []))];
  const staff = actors.length ? await db.$queryRaw<{ id: string; email: string }[]>`select id::text, email from easytive.admin_users where id = any(${actors}::uuid[])` : [];
  const emails = new Map(staff.map((s) => [s.id, s.email]));
  return {
    ...view(order),
    holdExpiresAt: order.holdExpiresAt,
    skus: Object.fromEntries(order.items.map((i) => [i.variantId, i.sku])),
    events: order.events.map(({ id: eventId, type, detail, createdAt, actorId }) => ({ id: eventId, type, detail, createdAt, by: actorId && (emails.get(actorId) ?? null) })),
    payments: order.payments.map((p) => ({ id: p.id, status: p.status, method: p.method, amountPaise: p.amountPaise, providerOrderId: p.providerOrderId, providerPaymentId: p.providerPaymentId, refundId: p.refundId, updatedAt: p.updatedAt })),
    messages: order.messages.map((m) => ({ id: m.id, channel: m.channel, kind: m.kind, status: m.status, createdAt: m.createdAt, dueAt: m.dueAt, sentAt: m.sentAt, tries: m.tries, canResend: canResend(m, order) })),
  };
}
