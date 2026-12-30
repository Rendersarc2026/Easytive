"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToBag, api, type Order } from "@/lib/shop-client";
import { Field, ShopForm } from "../account/form";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
type Request = Order["requests"][number];

function outcome({ kind, status, answer }: Request): string {
  if (status === "open") return "We’ll look at it and answer here.";
  if (status === "declined") return `We couldn’t do this. ${answer}`;
  return kind === "return" ? `We’ve accepted your return. ${answer}` : "We’ve cancelled it.";
}

type Props = { order: Order; orderKey?: string; onChange: (order: Order) => void };

/** What the customer has asked for, and what they still can: cancelling before it ships, returning after it arrives. */
export function Requests({ order, orderKey, onChange }: Props) {
  const { ask, requests } = order;
  const form = (kind: Request["kind"], label: string) => (
    <ShopForm
      label={label}
      busy="Sending…"
      send={async ({ reason }) => onChange((await api<{ order: Order }>("POST", `/orders/${order.id}/requests`, { kind, reason }, orderKey)).order)}
    >
      {(problems) => <Field name="reason" label="Reason" required maxLength={500} problem={problems.reason} />}
    </ShopForm>
  );
  return (
    <>
      {requests.length > 0 && (
        <div role="status" className="order-asked">
          {requests.map((r) => (
            <p key={r.kind}>
              <strong>
                You asked to {r.kind === "cancel" ? "cancel" : "return"} this order on {day.format(new Date(r.createdAt))}.
              </strong>{" "}
              {outcome(r)}
            </p>
          ))}
        </div>
      )}
      {ask?.cancel && (
        <details className="order-ask">
          <summary>Cancel this order</summary>
          <p>{order.paymentStatus === "paid" ? "If it hasn’t left yet, we’ll cancel it and refund you." : "If it hasn’t left yet, we’ll cancel it."}</p>
          {form("cancel", "Ask to cancel")}
        </details>
      )}
      {ask?.returnUntil && (
        <details className="order-ask">
          <summary>Return this order</summary>
          <p>
            You can ask until {day.format(new Date(ask.returnUntil))}. {ask.openedAccepted ? "Opened packs are fine." : "Packs must be unopened."} {ask.customerPaysReturn ? "You pay for sending it back." : "We pay for sending it back."}
          </p>
          {form("return", "Ask to return")}
        </details>
      )}
    </>
  );
}

export function OrderAgain({ items }: { items: Order["items"] }) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; problem: string }>({ busy: false, problem: "" });
  const again = async () => {
    setState({ busy: true, problem: "" });
    const missed: string[] = [];
    let reason = "";
    for (const i of items) {
      try {
        await addToBag(i.variantId, i.quantity);
      } catch (err) {
        missed.push(i.name);
        reason = (err as Error).message;
      }
    }
    if (!missed.length) return router.push("/bag");
    setState({ busy: false, problem: missed.length === items.length ? `Nothing was added. ${reason}` : `${missed.join(", ")} couldn’t be added. The rest is in your bag.` });
  };
  return (
    <>
      <button className="btn" type="button" disabled={state.busy} onClick={again}>
        {state.busy ? "Adding…" : "Order again"}
      </button>
      {state.problem && (
        <p className="form-problem" role="alert">
          {state.problem}
        </p>
      )}
    </>
  );
}
