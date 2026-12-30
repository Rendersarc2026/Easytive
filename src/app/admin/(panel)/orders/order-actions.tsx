import type { OrderRow } from "@/data/shop-admin";
import { RowActions, RowButton, RowLink } from "../row-action";
import { moveOrder } from "./actions";

type Props = { order: Pick<OrderRow, "id" | "number" | "status" | "method" | "requested" | "refundDue">; isOwner: boolean };

/** Opens the order, and takes its next step. */
export function OrderActions({ order: { id, number, status, method, requested, refundDue }, isOwner }: Props) {
  const href = `/admin/orders/${id}`;
  const step = (action: string, icon: "pack" | "allow", label: string, message: string) => (
    <RowButton icon={icon} label={label} of={number} action={moveOrder} fields={{ id, from: status, action }} confirm={{ title: `${label}: ${number}?`, message, mild: true }} />
  );
  // Requests and refunds are for owners. These need something typed or chosen, so they open the order.
  const next = requested ? (
    isOwner && <RowLink icon="answer" label="Answer request" of={number} href={href} />
  ) : refundDue ? (
    isOwner && <RowLink icon="refund" label="Refund" of={number} href={href} />
  ) : status === "confirmed" ? (
    step("pack", "pack", "Mark packed", "Do this once it is packed. If it was a mistake, you can go back a step on the order’s page.")
  ) : status === "packed" ? (
    <RowLink icon="ship" label="Ship" of={number} href={href} />
  ) : status !== "shipped" ? null : method === "cod" ? (
    // Also asks whether the cash was received.
    <RowLink icon="allow" label="Deliver" of={number} href={href} />
  ) : (
    step("deliver", "allow", "Mark delivered", "Do this once the customer has it. If it was a mistake, you can go back a step on the order’s page.")
  );
  return (
    <RowActions>
      <RowLink icon="view" label="View order" of={number} href={href} />
      {next}
    </RowActions>
  );
}
