"use server";

import { redirect } from "next/navigation";
import { createCoupon, StoreApiError, updateCoupon } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { readCouponForm } from "@/lib/coupon-form";
import type { FormState } from "../stay-form";

export async function saveCoupon(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const read = readCouponForm(fd);
  if ("problem" in read) return read;
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateCoupon(id, read.body);
    else await createCoupon({ code: read.code, ...read.body });
  } catch (err) {
    if (!(err instanceof StoreApiError)) throw err;
    return { problem: err.code === "code_taken" ? "That code already exists. Choose another, or change the old one." : "That didn’t save. Check the form and try again." };
  }
  if (!id) redirect("/admin/coupons");
  return { saved: "Saved. Checkout uses it now." };
}
