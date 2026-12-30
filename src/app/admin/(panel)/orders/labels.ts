import type { OrderRow } from "@/data/shop-admin";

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
};
export function eventLabel({ type, detail }: { type: string; detail: string }): string {
  const more = type === "undone" ? (STATUSES[detail as OrderRow["status"]] ?? detail) : detail;
  return `${EVENTS[type] ?? type}${more && `: ${more}`}`;
}
