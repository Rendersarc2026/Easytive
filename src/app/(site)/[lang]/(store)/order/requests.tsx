"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useShopText } from "@/components/shop/ShopText";
import type { Dict } from "@/i18n";
import { fill } from "@/i18n/fill";
import { orderDate } from "@/lib/catalogue";
import { addToBag, api, type Order } from "@/lib/shop-client";
import { Field, ShopForm } from "../account/form";

type Request = Order["requests"][number];

function outcome({ kind, status, answer }: Request, text: Dict["shop"]["order"]): string {
  if (status === "open") return text.open;
  if (status === "declined") return fill(text.declined, { answer });
  return kind === "return" ? fill(text.returnAccepted, { answer }) : text.cancelAccepted;
}

type Props = { order: Order; orderKey?: string; onChange: (order: Order) => void };

/** What the customer has asked for, and what they still can: cancelling before it ships, returning after it arrives. */
export function Requests({ order, orderKey, onChange }: Props) {
  const { lang, t } = useShopText();
  const text = t.order;
  const { ask, requests } = order;
  const form = (kind: Request["kind"], label: string) => (
    <ShopForm
      label={label}
      busy={t.sending}
      send={async ({ reason }) => onChange((await api<{ order: Order }>("POST", `/orders/${order.id}/requests`, { kind, reason }, orderKey)).order)}
    >
      {(problems) => <Field name="reason" label={text.reason} required maxLength={500} problem={problems.reason} />}
    </ShopForm>
  );
  return (
    <>
      {requests.length > 0 && (
        <div role="status" className="order-asked">
          {requests.map((r) => (
            <p key={r.kind}>
              <strong>{fill(r.kind === "cancel" ? text.askedCancel : text.askedReturn, { date: orderDate(lang, r.createdAt, "long") })}</strong> {outcome(r, text)}
            </p>
          ))}
        </div>
      )}
      {ask?.cancel && (
        <details className="order-ask">
          <summary>{text.cancelThis}</summary>
          <p>{order.paymentStatus === "paid" ? text.cancelTextPaid : text.cancelText}</p>
          {form("cancel", text.askCancel)}
        </details>
      )}
      {ask?.returnUntil && (
        <details className="order-ask">
          <summary>{text.returnThis}</summary>
          <p>
            {fill(text.returnUntil, { date: orderDate(lang, ask.returnUntil, "long") })} {ask.openedAccepted ? text.openedFine : text.unopened} {ask.customerPaysReturn ? text.youPay : text.wePay}
          </p>
          {form("return", text.askReturn)}
        </details>
      )}
    </>
  );
}

export function OrderAgain({ items }: { items: Order["items"] }) {
  const { t, to } = useShopText();
  const text = t.order;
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
    if (!missed.length) return router.push(to("/bag"));
    setState({ busy: false, problem: missed.length === items.length ? fill(text.noneAdded, { reason }) : fill(text.someMissed, { names: missed.join(", ") }) });
  };
  return (
    <>
      <button className="btn" type="button" disabled={state.busy} onClick={again}>
        {state.busy ? t.product.adding : text.again}
      </button>
      {state.problem && (
        <p className="form-problem" role="alert">
          {state.problem}
        </p>
      )}
    </>
  );
}
