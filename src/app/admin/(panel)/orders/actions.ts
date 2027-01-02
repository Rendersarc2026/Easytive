"use server";

// Moving an order along, cancelling and refunding. The store API decides what is allowed.

import { refresh, updateTag } from "next/cache";
import { answerRequest, refundOrder, resendMessage, stepOrder, StoreApiError } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import type { FormState } from "../stay-form";

const PROBLEMS: Record<string, string> = {
  "body.courier": "Enter who is delivering it, in up to 60 letters.",
  "body.trackingNumber": "The tracking number can be up to 60 letters and numbers.",
  "body.cashReceived": "Choose whether the cash was received.",
  "body.restock": "Choose whether it can be sold again.",
  "body.answer": "Write an answer for the customer, in up to 500 letters.",
  "body.reason": "Enter a reason, in up to 300 letters.",
  wrong_step: "This order has changed since you opened the page. Reload the page to see where it is now.",
  owner_only: "Only an owner can do this.",
  refund_failed: "The refund didn’t go through. Try again in a few minutes; it can’t be sent twice. If it keeps failing, check the balance in your Razorpay dashboard.",
};
const UNKNOWN = "That didn’t work. Reload the page and try again.";

async function attempt(change: () => Promise<unknown>): Promise<FormState> {
  try {
    await change();
  } catch (err) {
    if (!(err instanceof StoreApiError)) throw err;
    return { problem: PROBLEMS[err.paths[0]] ?? PROBLEMS[err.code] ?? UNKNOWN };
  }
  refresh();
  return {};
}

export async function moveOrder(_state: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const text = (name: string) => String(fd.get(name) ?? "");
  const action = text("action");
  const cash = text("cashReceived");
  const restock = text("restock");
  return attempt(async () => {
    await stepOrder(text("id"), {
      action,
      from: text("from"),
      ...(action === "ship" && { courier: text("courier"), trackingNumber: text("trackingNumber") }),
      ...(cash && { cashReceived: cash === "yes" }),
      ...(restock && { restock: restock === "yes" }),
      ...((action === "cancel" || action === "return") && { reason: text("reason") }),
    });
    // Its packs may be on sale again.
    if (action === "cancel" || action === "return") updateTag("catalogue");
  });
}

export async function answerCustomer(_state: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  return attempt(() => answerRequest(String(fd.get("id") ?? ""), { accept: fd.get("accept") === "yes", answer: String(fd.get("answer") ?? "") }));
}

export async function sendRefund(_state: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  return attempt(() => refundOrder(String(fd.get("id") ?? "")));
}

export async function sendAgain(_state: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  return attempt(() => resendMessage(String(fd.get("id") ?? ""), String(fd.get("messageId") ?? "")));
}
