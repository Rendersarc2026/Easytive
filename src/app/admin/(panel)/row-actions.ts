"use server";

// The buttons at the end of a table's rows. The store API checks each change again.

import { refresh, updateTag } from "next/cache";
import { blockCustomer, showProduct, StoreApiError, switchCoupon } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import type { FormState } from "./stay-form";

/** `id` says which row; `to` is the new state, so clicking an old page twice does no harm. */
async function change(fd: FormData, save: (id: string, on: boolean) => Promise<void>): Promise<FormState> {
  try {
    await save(String(fd.get("id") ?? ""), fd.get("to") === "on");
  } catch (err) {
    if (!(err instanceof StoreApiError)) throw err;
    return { problem: "That didn’t work. Reload the page and try again." };
  }
  refresh();
  return {};
}

export async function setCustomerBlocked(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  return change(fd, blockCustomer);
}

export async function setCouponOn(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  return change(fd, switchCoupon);
}

export async function setProductShown(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  return change(fd, async (id, on) => {
    await showProduct(id, on);
    updateTag("catalogue");
  });
}
