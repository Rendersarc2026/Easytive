"use client";

import type { ReactNode } from "react";
import type { AdminOrder } from "@/data/shop-admin";
import { formatPaise } from "@/lib/catalogue";
import { StayForm, TextField, type Confirm } from "../../stay-form";
import { moveOrder, sendRefund } from "../actions";
import { STATUSES } from "../labels";

type Order = Pick<AdminOrder, "id" | "status" | "method" | "paymentStatus" | "totals">;

/** What can be done to the order now: its next step, one step back, or cancelling it. */
export function Steps({ order }: { order: Order }) {
  const { id, status, method, paymentStatus, totals } = order;
  const byCash = method === "cod";
  const total = formatPaise(totals.totalPaise);
  const step = (action: string, label: string, busy: string, children?: ReactNode, confirm?: Confirm) => (
    // A new key for a new state, so nothing typed or said is carried over.
    <StayForm key={`${action}/${status}/${paymentStatus}`} action={moveOrder} label={label} busy={busy} confirm={confirm}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={status} />
      <input type="hidden" name="action" value={action} />
      {children}
    </StayForm>
  );
  return (
    <div className="a-card pa-steps">
      <h2>Status</h2>
      <p role="status">
        <strong>{STATUSES[status]}</strong>
      </p>
      {status === "confirmed" && step("pack", "Mark as packed", "Saving…")}
      {status === "packed" &&
        step(
          "ship",
          "Mark as shipped",
          "Saving…",
          <div className="pa-stepfields">
            <TextField name="courier" label="Courier" required max={60} hint="Such as Delhivery, or Own delivery. The customer sees this." />
            <TextField name="trackingNumber" label="Tracking number" max={60} hint="Leave empty if there is none." />
          </div>,
        )}
      {status === "shipped" &&
        step(
          "deliver",
          "Mark as delivered",
          "Saving…",
          byCash && (
            <fieldset className="pa-choice">
              <legend className="a-label">Was the {total} in cash received?</legend>
              <label className="a-check">
                <input type="radio" name="cashReceived" value="yes" required /> Yes
              </label>
              <label className="a-check">
                <input type="radio" name="cashReceived" value="no" /> Not yet
              </label>
            </fieldset>
          ),
        )}
      {status === "delivered" && byCash && paymentStatus === "unpaid" && step("cash", `Mark ${total} as received`, "Saving…")}
      {(status === "packed" || status === "shipped" || status === "delivered") && (
        <details>
          <summary>Marked as {STATUSES[status].toLowerCase()} by mistake?</summary>
          {step("undo", "Go back one step", "Saving…")}
        </details>
      )}
      {(status === "confirmed" || status === "packed") && (
        <details>
          <summary>Cancel this order</summary>
          {step("cancel", "Cancel order", "Cancelling…", <TextField name="reason" label="Reason" required max={300} hint="Only staff see this." />, {
            title: "Cancel this order?",
            keepLabel: "Keep order",
            message: `Its items go back into stock${paymentStatus === "paid" ? `, and ${total} is refunded to the customer` : ""}. This can’t be undone.`,
          })}
        </details>
      )}
    </div>
  );
}

export function RefundForm({ id, paise }: { id: string; paise: number }) {
  const amount = formatPaise(paise);
  return (
    <StayForm action={sendRefund} label={`Refund ${amount}`} busy="Refunding…" confirm={{ title: `Refund ${amount}?`, message: "It goes back to the way the customer paid. This can’t be undone." }}>
      <input type="hidden" name="id" value={id} />
    </StayForm>
  );
}
