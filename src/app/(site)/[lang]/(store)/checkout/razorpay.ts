"use client";

import { inPageLanguage } from "@/lib/shop-client";

// Razorpay's pop-up: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/
// Its script may run only on /checkout (next.config.ts).

type Returned = { razorpay_payment_id: string; razorpay_signature: string };
type Options = {
  key: string;
  order_id: string;
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  timeout: number;
  retry: { enabled: boolean; max_count: number };
  theme: { color: string };
  modal: { confirm_close: boolean; ondismiss: () => void };
  handler: (returned: Returned) => void;
};
declare global {
  interface Window {
    Razorpay?: new (options: Options) => { open: () => void };
  }
}

let loading: Promise<void> | null = null;

/** Safe to call early, and again after a failure. */
export function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return (loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error(inPageLanguage("The payment window couldn’t load. Check your connection, turn off any blocker for this page, then try again. You have not been charged.")));
    };
    document.head.append(script);
  }));
}

export type Payment = { keyId: string; orderId: string; amountPaise: number; seconds: number };

/** Opens the pop-up. Ends with the signed return, or null if the shopper closed it. */
export async function pay(payment: Payment, about: { number: string; name: string; email: string; phone: string }): Promise<Returned | null> {
  await loadRazorpay();
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: payment.amountPaise,
      currency: "INR",
      name: "Easytive",
      description: `Order ${about.number}`,
      prefill: { name: about.name, email: about.email, contact: `+91${about.phone}` },
      timeout: payment.seconds,
      retry: { enabled: true, max_count: 4 },
      theme: { color: "#22211f" },
      modal: { confirm_close: true, ondismiss: () => resolve(null) },
      handler: resolve,
    }).open();
  });
}
