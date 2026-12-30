// Reads the admin's shop settings form into the body the store API takes. The
// API checks everything again; the checks here explain a mistake in the form's words.

import { toPaise } from "./product-form.ts";

export type Settings = {
  delivery: { freeFromPaise: number; chargePaise: number; blockedPincodes: string[] };
  cod: { enabled: boolean; feePaise: number; maxOrderPaise: number };
  returns: { days: number; openedAccepted: boolean; customerPaysReturn: boolean };
  seller: { legalName: string; address: string; stateCode: string; gstin: string; email: string; phone: string; invoicePrefix: string };
};

export function readSettingsForm(fd: FormData): { body: Settings } | { problem: string } {
  const text = (key: string) => String(fd.get(key) ?? "").replaceAll("\r", "").trim();
  const ticked = (key: string) => fd.get(key) === "on";

  const amounts: Record<string, number> = {};
  for (const [key, label] of [["freeFrom", "Free delivery from"], ["charge", "Delivery charge"], ["codFee", "Cash on delivery fee"], ["codMax", "Largest cash on delivery order"]] as const) {
    const paise = toPaise(text(key));
    if (paise === null) return { problem: `${label}: type an amount in rupees, such as 49 or 49.50. Use 0 for none.` };
    if (paise > 10_000_000) return { problem: `${label}: the most is Rs. 1,00,000.` };
    amounts[key] = paise;
  }
  const blockedPincodes = [...new Set(text("blockedPincodes").split(/[\s,;]+/).filter(Boolean))];
  const badPin = blockedPincodes.find((pin) => !/^[1-9]\d{5}$/.test(pin));
  if (badPin) return { problem: "One of the PIN codes doesn’t have 6 digits. Put one on each line." };
  const days = text("returnDays");
  if (!/^\d{1,2}$/.test(days) || Number(days) > 90) return { problem: "Days to ask for a return must be a whole number from 0 to 90." };

  return {
    body: {
      delivery: { freeFromPaise: amounts.freeFrom, chargePaise: amounts.charge, blockedPincodes },
      cod: { enabled: ticked("codEnabled"), feePaise: amounts.codFee, maxOrderPaise: amounts.codMax },
      returns: { days: Number(days), openedAccepted: ticked("openedAccepted"), customerPaysReturn: ticked("customerPaysReturn") },
      seller: {
        legalName: text("legalName"),
        address: text("address"),
        stateCode: text("stateCode"),
        gstin: text("gstin").replace(/\s/g, "").toUpperCase(),
        email: text("email"),
        phone: text("phone"),
        invoicePrefix: text("invoicePrefix").toUpperCase(),
      },
    },
  };
}

export const settingsProblems: Record<string, string> = {
  "seller.gstin": "Check the GSTIN: 15 letters and digits, starting with the number of the state you chose.",
  "seller.email": "That email address doesn’t look right.",
  "seller.invoicePrefix": "The start of invoice numbers can be 1 to 4 letters or digits, but not TEST.",
  "seller.stateCode": "Choose the state the business is registered in.",
  "seller.legalName": "The company name can have up to 120 characters.",
  "seller.address": "The company address can have up to 300 characters.",
  "seller.phone": "The phone number can have up to 20 characters.",
  "delivery.blockedPincodes": "Check the list of PIN codes: up to 2,000, with 6 digits each.",
};
