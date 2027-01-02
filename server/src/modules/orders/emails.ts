import type { Prisma } from "../../generated/prisma/client.js";
import { rupees } from "../../lib/rupees.js";
import { STATES } from "../../shared/states.js";
import type { Settings } from "../settings/settings.service.js";
import { orderCode, STANDING } from "./holds.js";
import type { Kind } from "./queue.js";
import { ALREADY_SHIPPED, whatCanBeAsked } from "./requests.js";

// The words of every email about an order. Staff's own reasons for cancelling
// or returning are never in them: the admin promises that only staff see those.

export const emailParts = { items: { orderBy: { position: "asc" } }, requests: { where: { isActive: true } } } satisfies Prisma.OrderInclude;
type Order = Prisma.OrderGetPayload<{ include: typeof emailParts }>;
type About = { order: Order; detail: string; settings: Settings };
type Words = { subject: string; lines: string[] };

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const BANKS = "Banks usually take 5 to 7 working days to show it.";

/** Where the money is, after an order was cancelled or came back. */
function money({ method, paymentStatus }: Order): string {
  if (paymentStatus === "refunded") return method === "cod" ? "We’ve sent your money back." : `We’ve sent your money back to the way you paid. ${BANKS}`;
  if (paymentStatus === "refund_due") return method === "cod" ? "We’re sending your money back. As you paid in cash, we’ll contact you about how to send it." : "We’re sending your money back, and will email you when it has gone.";
  return "There is nothing to pay.";
}

const answer = (o: Order, kind: string) => o.requests.find((r) => r.kind === kind)?.answer ?? "";

const WRITE: Record<Kind, (code: string, about: About) => Words> = {
  confirmed: (code, { order: o }) => {
    const row = (label: string, paise: number, sign = "") => (paise ? [`${label}: ${sign}${rupees(paise)}`] : []);
    return {
      subject: `Your Easytive order ${code}`,
      lines: [
        `Thank you. We have your order ${code}.`,
        "",
        ...o.items.map((i) => `${i.quantity} x ${i.name}, ${i.packName}: ${rupees(i.quantity * i.unitPricePaise)}`),
        "",
        ...row("Discount", o.discountPaise, "-"),
        o.shippingPaise ? `Delivery: ${rupees(o.shippingPaise)}` : "Delivery: free",
        ...row("Cash on delivery fee", o.codFeePaise),
        `Total: ${rupees(o.totalPaise)}, ${o.method === "cod" ? "to pay when it arrives" : "paid"}`,
        "",
        "Delivery to:",
        ...[o.fullName, o.line1, o.line2, `${o.city}, ${STATES[o.stateCode]} ${o.pincode}`].filter(Boolean),
      ],
    };
  },
  shipped: (code, { order: o }) => ({
    subject: `Your order ${code} is on its way`,
    lines: [
      `Your order ${code} is on its way.`,
      "",
      `Delivered by: ${o.courier}`,
      ...(o.trackingNumber ? [`Tracking number: ${o.trackingNumber}`] : []),
      ...(o.method === "cod" && o.paymentStatus === "unpaid" ? ["", `Please keep ${rupees(o.totalPaise)} ready for the courier.`] : []),
      ...(answer(o, "cancel") === ALREADY_SHIPPED ? ["", "You asked to cancel this order, but it had already been handed to the courier."] : []),
    ],
  }),
  delivered: (code, { order: o, settings }) => {
    const { returnUntil, openedAccepted, customerPaysReturn } = whatCanBeAsked(o, settings);
    return {
      subject: `Your order ${code} was delivered`,
      lines: [
        `Your order ${code} was delivered. If anything isn’t right, contact us and quote this number.`,
        ...(returnUntil
          ? ["", `You can ask to return it until ${day.format(returnUntil)}, on your order page. ${openedAccepted ? "Opened packs are fine." : "Packs must be unopened."} ${customerPaysReturn ? "You pay for sending it back." : "We pay for sending it back."}`]
          : []),
      ],
    };
  },
  cancelled: (code, { order }) => ({ subject: `Your order ${code} was cancelled`, lines: [`Your order ${code} was cancelled. ${money(order)}`] }),
  returned: (code, { order }) => ({ subject: `We have your return for order ${code}`, lines: [`We have your return for order ${code}. ${money(order)}`] }),
  refunded: (code, { detail }) => ({ subject: `Your refund for order ${code}`, lines: [`We’ve sent ${detail} back to the way you paid, for order ${code}. ${BANKS}`] }),
  paid_back: (code, { detail }) => ({ subject: `Your refund for order ${code}`, lines: [`We’ve sent you ${detail} back, for order ${code}.`] }),
  cancel_declined: (code, { order }) => ({ subject: `Your request to cancel order ${code}`, lines: [`We’re sorry, we can’t cancel your order ${code}. Our answer:`, "", answer(order, "cancel")] }),
  return_accepted: (code, { order }) => ({ subject: `You can return order ${code}`, lines: [`You can send back your order ${code}:`, "", answer(order, "return"), "", "We’ll send your money back once it has arrived."] }),
  return_declined: (code, { order }) => ({ subject: `Your request to return order ${code}`, lines: [`We’re sorry, we can’t take back your order ${code}. Our answer:`, "", answer(order, "return")] }),
  link: (code) => ({ subject: `Your order ${code}`, lines: [`You asked us for the link to your order ${code}. If it wasn’t you, you can ignore this email.`] }),
};

export const isKind = (kind: string): kind is Kind => Object.hasOwn(WRITE, kind);

/** False once the order has moved on, or a step was undone: then the message must not go. */
export function stillTrue(kind: string, { status }: { status: string }): boolean {
  if (kind === "confirmed") return STANDING.includes(status);
  if (kind === "shipped" || kind === "delivered") return status === kind;
  return isKind(kind);
}

export function writeEmail(kind: Kind, about: About, siteUrl: string) {
  const { order: o } = about;
  const { subject, lines } = WRITE[kind](orderCode(o.number), about);
  const text = [
    `Hello ${o.fullName},`,
    "",
    ...lines,
    "",
    kind === "confirmed" ? "See your order and invoice:" : "See your order:",
    `${siteUrl}/order#id=${o.id}&key=${o.accessKey}`,
    "",
    "Anyone with this link can see the order, so please don’t forward it.",
  ].join("\n");
  return { to: o.email, subject, text };
}
