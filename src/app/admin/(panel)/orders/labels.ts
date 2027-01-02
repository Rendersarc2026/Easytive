import type { AdminOrder, OrderRow } from "@/data/shop-admin";

type State = Pick<OrderRow, "status" | "method" | "paymentStatus"> & { refundDue: boolean };

export const STATUSES: Record<OrderRow["status"], string> = {
  pending: "Waiting for payment",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  returned: "Returned",
  expired: "Not completed",
  cancelled: "Cancelled",
};
export function paymentLabel({ method, paymentStatus, refundDue }: State): string {
  if (refundDue) return "Refund due";
  if (paymentStatus === "refunded") return "Refunded";
  if (method === "cod") return paymentStatus === "paid" ? "Cash received" : "Cash on delivery";
  return paymentStatus === "paid" ? "Paid online" : "Not paid";
}
export const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

const EVENTS: Record<string, string> = {
  placed: "Order placed",
  paid: "Payment received",
  payment_failed: "A payment attempt failed",
  confirmed: "Order confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cash_received: "Cash received",
  undone: "Step undone",
  returned: "Returned",
  asked_cancel: "The customer asked to cancel",
  cancel_declined: "Cancel request declined",
  asked_return: "The customer asked to return it",
  return_accepted: "Return accepted",
  return_declined: "Return declined",
  cancelled: "Cancelled, and its stock put back",
  expired: "Closed, and its stock put back",
  refund_due: "Money to refund",
  refunded: "Refunded",
  refund_failed: "The bank sent a refund back",
};
export function eventLabel({ type, detail }: { type: string; detail: string }): string {
  const more = type === "undone" ? (STATUSES[detail as OrderRow["status"]] ?? detail) : detail;
  return `${EVENTS[type] ?? type}${more && `: ${more}`}`;
}

const MESSAGES: Record<string, string> = {
  confirmed: "Order confirmed",
  shipped: "On its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Return received",
  refunded: "Refund sent",
  paid_back: "Refund sent",
  cancel_declined: "Cancel request declined",
  return_accepted: "Return accepted",
  return_declined: "Return declined",
  link: "Link to the order, asked for on the site",
};
export const messageLabel = (kind: string): string => MESSAGES[kind] ?? kind;
export function messageState({ status, dueAt, sentAt, tries }: AdminOrder["messages"][number]): string {
  if (status === "sent") return `Sent ${when.format(new Date(sentAt!))}`;
  if (status === "failed") return `Not sent, after ${tries} tries`;
  if (status === "dropped") return "Not sent: no longer needed";
  if (status === "sending") return "Sending";
  return tries ? `Didn’t go through. Trying again ${when.format(new Date(dueAt))}` : `Goes out ${when.format(new Date(dueAt))}`;
}
