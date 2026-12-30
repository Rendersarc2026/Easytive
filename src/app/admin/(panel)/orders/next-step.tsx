"use client";

import Link from "next/link";
import type { OrderRow } from "@/data/shop-admin";
import { StayForm } from "../stay-form";
import { moveOrder } from "./actions";

/** An order's next step, from the list. One that needs something typed or chosen opens the order instead. Requests and refunds are for owners. */
export function NextStep({ order: { id, number, status, method, requested, refundDue }, isOwner }: { order: Pick<OrderRow, "id" | "number" | "status" | "method" | "requested" | "refundDue">; isOwner: boolean }) {
  const open = (label: string) => (
    <Link className="a-btn small ghost" href={`/admin/orders/${id}`} prefetch={false} aria-label={`${label} ${number}`}>
      {label}
    </Link>
  );
  const step = (action: string, label: string) => (
    <StayForm key={status} action={moveOrder} label={label} busy="Saving…">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={status} />
      <input type="hidden" name="action" value={action} />
    </StayForm>
  );
  if (requested) return open(isOwner ? "Answer" : "View");
  if (refundDue) return open(isOwner ? "Refund" : "View");
  if (status === "confirmed") return step("pack", "Mark packed");
  if (status === "packed") return open("Ship");
  // Cash on delivery also asks whether the cash was received.
  if (status === "shipped") return method === "cod" ? open("Deliver") : step("deliver", "Mark delivered");
  return open("View");
}
