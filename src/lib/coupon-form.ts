// Reads the admin's coupon form into the body the store API takes, and turns
// saved values back into form text. The API checks everything again.

import { toPaise } from "./product-form.ts";

export type CouponBody = {
  kind: "percent" | "fixed";
  /** A percentage, or paise. */
  value: number;
  minSubtotalPaise: number;
  maxDiscountPaise: number | null;
  startsAt: string | null;
  endsAt: string | null;
  maxUses: number | null;
  maxUsesPerEmail: number | null;
  isActive: boolean;
};

const DAY = 86_400_000;
/** The moment a day begins in India. Null if there is no such day. */
function dayStart(day: string): number | null {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00+05:30`) : NaN;
  return Number.isNaN(at) ? null : at;
}
const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" });
/** For a date field. An end is stored as the start of the day after, so `last` steps back into the last day. */
export const toDay = (iso: string | null, last = false) => (iso ? indiaDay.format(new Date(Date.parse(iso) - (last ? 1 : 0))) : "");

export function readCouponForm(fd: FormData): { code: string; body: CouponBody } | { problem: string } {
  const text = (key: string) => String(fd.get(key) ?? "").trim();
  const code = text("code").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{3,24}$/.test(code)) return { problem: "The code must be 3 to 24 letters and digits, such as WELCOME10." };

  const kind = text("kind") === "fixed" ? "fixed" : "percent";
  const value = kind === "fixed" ? toPaise(text("value")) : /^\d{1,3}%?$/.test(text("value")) ? parseInt(text("value"), 10) : null;
  if (kind === "percent" && (!value || value > 100)) return { problem: "Discount: for a percentage, type a whole number from 1 to 100." };
  if (!value || value > 10_000_000) return { problem: "Discount: type an amount in rupees, such as 100. The most is Rs. 1,00,000." };

  const min = text("min") ? toPaise(text("min")) : 0;
  if (min === null || min > 10_000_000) return { problem: "Smallest order: type an amount in rupees, such as 500, or leave it empty." };
  const most = text("most") ? toPaise(text("most")) : null;
  if (text("most") && kind === "fixed") return { problem: "Largest discount only applies to a percentage. Leave it empty." };
  if (text("most") && (!most || most > 10_000_000)) return { problem: "Largest discount: type an amount in rupees, such as 200, or leave it empty." };

  const [from, until] = [dayStart(text("from")), dayStart(text("until"))];
  if ((text("from") && from === null) || (text("until") && until === null)) return { problem: "Choose the days from the calendar, or leave them empty." };
  if (from !== null && until !== null && until < from) return { problem: "The last day can’t be before the first day." };

  const limits: Record<string, number | null> = {};
  for (const [key, label] of [["maxUses", "Uses in total"], ["maxUsesPerEmail", "Uses for each customer"]] as const) {
    if (text(key) && !/^[1-9]\d{0,5}$/.test(text(key))) return { problem: `${label}: type a whole number, or leave it empty for no limit.` };
    limits[key] = text(key) ? Number(text(key)) : null;
  }
  const iso = (at: number | null) => (at === null ? null : new Date(at).toISOString());
  return {
    code,
    body: {
      kind,
      value,
      minSubtotalPaise: min,
      maxDiscountPaise: most,
      startsAt: iso(from),
      endsAt: iso(until === null ? null : until + DAY),
      maxUses: limits.maxUses,
      maxUsesPerEmail: limits.maxUsesPerEmail,
      isActive: fd.get("on") === "on",
    },
  };
}

type State = Pick<CouponBody, "isActive" | "startsAt" | "endsAt" | "maxUses"> & { uses: number };
export function couponState({ isActive, startsAt, endsAt, maxUses, uses }: State, now: number): string {
  if (!isActive) return "Off";
  if (endsAt && Date.parse(endsAt) <= now) return "Ended";
  if (maxUses !== null && uses >= maxUses) return "Used up";
  return startsAt && Date.parse(startsAt) > now ? "Not started" : "On";
}
