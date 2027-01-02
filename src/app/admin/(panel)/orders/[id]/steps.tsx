"use client";

import type { ReactNode } from "react";
import type { AdminOrder } from "@/data/shop-admin";
import { formatPaise } from "@/lib/catalogue";
import { StayForm, TextField, type Confirm } from "../../stay-form";
import { answerCustomer, moveOrder, sendRefund } from "../actions";
import { STATUSES } from "../labels";

type Order = Pick<AdminOrder, "id" | "status" | "method" | "paymentStatus" | "totals" | "requests">;

/** What can be done to the order now: its next step, one step back, or cancelling it. Anything about money is for owners. */
export function Steps({ order, isOwner }: { order: Order; isOwner: boolean }) {
  const { id, status, method, paymentStatus, totals, requests } = order;
  const open = requests.find((r) => r.status === "open");
  const asked = (kind: string) => requests.find((r) => r.kind === kind && r.status !== "declined");
  const returning = asked("return")?.status === "accepted";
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
      {open && (
        <div className="pa-alert">
          <p>
            <strong>The customer asked to {open.kind === "cancel" ? "cancel this order" : "return this order"}:</strong> {open.reason}
          </p>
          {!isOwner ? (
            <p>An owner needs to answer this.{open.kind === "cancel" && " Wait before sending it."}</p>
          ) : open.kind === "cancel" ? (
            <p>To agree, use “Cancel this order” below.</p>
          ) : (
            <details open>
              <summary>Accept the return</summary>
              <Answer id={id} accept label="Accept return" hint="Tell the customer how to send it back. We email this to them. The refund comes after it arrives." />
            </details>
          )}
          {isOwner && (
            <details>
              <summary>Say no</summary>
              <Answer id={id} accept={false} label="Decline" hint="Say why. We email this to the customer." />
            </details>
          )}
        </div>
      )}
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
      {isOwner &&
        status === "returned" &&
        byCash &&
        paymentStatus === "refund_due" &&
        step("paid_back", `Mark ${total} as paid back`, "Saving…", <p>The customer paid in cash, so send the money by bank transfer or UPI yourself. Then mark it here.</p>)}
      {isOwner && status === "delivered" && (
        <details open={returning}>
          <summary>{returning ? "The return has arrived" : "Record a return"}</summary>
          {step(
            "return",
            "Mark as returned",
            "Saving…",
            <>
              <TextField name="reason" label="Reason" value={asked("return")?.reason.slice(0, 300)} required max={300} hint="Only staff see this." />
              <fieldset className="pa-choice">
                <legend className="a-label">Can the packs be sold again?</legend>
                <label className="a-check">
                  <input type="radio" name="restock" value="yes" required /> Yes, put them back in stock
                </label>
                <label className="a-check">
                  <input type="radio" name="restock" value="no" /> No
                </label>
              </fieldset>
            </>,
            {
              title: "Mark as returned?",
              keepLabel: "Not yet",
              message: `Do this once the packs are back with you.${paymentStatus === "paid" ? (byCash ? ` You then pay ${total} back yourself.` : ` ${total} is refunded to the customer.`) : ""} This can’t be undone.`,
            },
          )}
        </details>
      )}
      {(status === "packed" || status === "shipped" || status === "delivered") && (
        <details>
          <summary>Marked as {STATUSES[status].toLowerCase()} by mistake?</summary>
          {step("undo", "Go back one step", "Saving…")}
        </details>
      )}
      {isOwner && (status === "confirmed" || status === "packed") && (
        <details open={open?.kind === "cancel"}>
          <summary>Cancel this order</summary>
          {step("cancel", "Cancel order", "Cancelling…", <TextField name="reason" label="Reason" value={asked("cancel") && `Asked by the customer: ${asked("cancel")!.reason}`.slice(0, 300)} required max={300} hint="Only staff see this." />, {
            title: "Cancel this order?",
            keepLabel: "Keep order",
            message: `Its items go back into stock${paymentStatus === "paid" ? `, and ${total} is refunded to the customer` : ""}. This can’t be undone.`,
          })}
        </details>
      )}
    </div>
  );
}

function Answer({ id, accept, label, hint }: { id: string; accept: boolean; label: string; hint: string }) {
  return (
    <StayForm action={answerCustomer} label={label} busy="Sending…">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="accept" value={accept ? "yes" : "no"} />
      <TextField name="answer" label="Answer to the customer" required max={500} rows={3} hint={hint} />
    </StayForm>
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

/** For a refund the bank sent back, once the owner has sorted it out. */
export function PaidBackForm({ id, status, paise }: { id: string; status: string; paise: number }) {
  const amount = formatPaise(paise);
  return (
    <StayForm action={moveOrder} label={`Mark ${amount} as paid back`} busy="Saving…" confirm={{ title: `Mark ${amount} as paid back?`, message: "Do this once the money has gone. The customer gets an email saying so. This can’t be undone." }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={status} />
      <input type="hidden" name="action" value="paid_back" />
    </StayForm>
  );
}
