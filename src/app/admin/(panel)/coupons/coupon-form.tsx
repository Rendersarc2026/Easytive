"use client";

import { useId } from "react";
import type { Coupon } from "@/data/shop-admin";
import { toDay } from "@/lib/coupon-form";
import { toRupees } from "@/lib/product-form";
import { Field, StayForm, TextField } from "../stay-form";
import { saveCoupon } from "./actions";

function DateField({ name, label, value, hint }: { name: string; label: string; value: string; hint: string }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint}>
      <input className="a-input" id={id} type="date" name={name} defaultValue={value} aria-describedby={`${id}-hint`} />
    </Field>
  );
}

export function CouponForm({ coupon: c }: { coupon?: Coupon }) {
  const kindId = useId();
  const amount = c && (c.kind === "fixed" ? toRupees(c.value) : c.value);
  return (
    <StayForm action={saveCoupon} label={c ? "Save changes" : "Add coupon"} busy="Saving…">
      <div className="a-cards">
        <div className="a-card">
          <h2>Discount</h2>
          {c ? (
            <>
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="code" value={c.code} />
            </>
          ) : (
            <TextField name="code" label="Code" required max={40} hint="What customers type, such as WELCOME10. It can’t be changed later." />
          )}
          <div className="a-grid2 even">
            <Field id={kindId} label="Type" required>
              <select className="a-input" id={kindId} name="kind" defaultValue={c?.kind ?? "percent"}>
                <option value="percent">Percentage</option>
                <option value="fixed">Amount in rupees</option>
              </select>
            </Field>
            <TextField name="value" label="Discount" value={amount} required max={12} numeric hint="10 means 10%, or Rs. 10, by the type you chose." />
            <TextField name="min" label="Smallest order (Rs.)" value={c?.minSubtotalPaise ? toRupees(c.minSubtotalPaise) : ""} max={12} numeric hint="Leave empty for any order." />
            <TextField name="most" label="Largest discount (Rs.)" value={c?.maxDiscountPaise ? toRupees(c.maxDiscountPaise) : ""} max={12} numeric hint="Only for a percentage. Leave empty for no limit." />
          </div>
        </div>
        <div className="a-card">
          <h2>When and how often</h2>
          <div className="a-grid2 even">
            <DateField name="from" label="First day" value={toDay(c?.startsAt ?? null)} hint="Leave empty to start now." />
            <DateField name="until" label="Last day" value={toDay(c?.endsAt ?? null, true)} hint="Works until the end of this day. Leave empty for no end." />
            <TextField name="maxUses" label="Uses in total" value={c?.maxUses} max={6} numeric hint="Leave empty for no limit." />
            <TextField name="maxUsesPerEmail" label="Uses for each customer" value={c ? c.maxUsesPerEmail : 1} max={6} numeric hint="Counted by email address. Leave empty for no limit." />
          </div>
          <label className="a-check">
            <input type="checkbox" name="on" defaultChecked={c?.isActive ?? true} /> Customers can use it
          </label>
        </div>
      </div>
    </StayForm>
  );
}
