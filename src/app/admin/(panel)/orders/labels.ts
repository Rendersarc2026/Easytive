import type { OrderRow } from "@/data/shop-admin";

type State = Pick<OrderRow, "status" | "method" | "paymentStatus"> & { refundDue: boolean };

export const statusLabel = ({ status }: State) => ({ pending: "Waiting for payment", confirmed: "Confirmed", expired: "Not completed", cancelled: "Cancelled" })[status];
export const paymentLabel = ({ method, paymentStatus, refundDue }: State) => (refundDue ? "Refund due" : paymentStatus === "paid" ? "Paid online" : method === "cod" ? "Cash on delivery" : "Not paid");
export const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export const EVENTS: Record<string, string> = {
  placed: "Order placed",
  paid: "Payment received",
  payment_failed: "A payment attempt failed",
  confirmed: "Order confirmed",
  expired: "Closed, and its stock put back",
  refund_due: "Money to refund",
};
