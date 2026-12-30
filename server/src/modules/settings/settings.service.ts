import { z } from "zod";
import type { Db } from "../../db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { STATES } from "../../shared/states.js";

// Store rules kept in store_setting, one row per group. No row, or one that
// makes no sense, means the defaults here.

const text = (max: number) => z.string().trim().max(max);
const paise = z.number().int().min(0).max(10_000_000);
const pin = z.string().regex(/^[1-9]\d{5}$/, "A PIN code has 6 digits.");

export const settingsShape = {
  delivery: z.strictObject({
    /** Orders of this much or more are delivered free. Rs. 999 is the client's rule. */
    freeFromPaise: paise,
    /** Below that. Rs. 49 is a stand-in until the client decides. */
    chargePaise: paise.default(4_900),
    blockedPincodes: z.array(pin).max(2_000).default([]),
  }),
  cod: z.strictObject({ enabled: z.boolean(), feePaise: paise, maxOrderPaise: paise }),
  returns: z.strictObject({ days: z.number().int().min(0).max(90), openedAccepted: z.boolean(), customerPaysReturn: z.boolean() }),
  /** Printed on invoices. Blank until the client sends them. */
  seller: z
    .strictObject({
      legalName: text(120),
      address: text(300),
      stateCode: z.string().refine((code) => Object.hasOwn(STATES, code), "Choose a state."),
      gstin: z.union([z.literal(""), z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "A GSTIN has 15 letters and digits.")]),
      email: z.union([z.literal(""), z.email().max(254)]),
      phone: text(20),
      /** TEST is kept for sample invoices. */
      invoicePrefix: z.string().regex(/^(?!TEST$)[A-Z0-9]{1,4}$/, "Use 1 to 4 capital letters or digits, but not TEST."),
    })
    .refine((s) => !s.gstin || s.gstin.startsWith(s.stateCode), { path: ["gstin"], message: "The GSTIN belongs to another state." }),
};
export type Settings = { [Group in keyof typeof settingsShape]: z.output<(typeof settingsShape)[Group]> };

export const DEFAULTS: Settings = {
  delivery: { freeFromPaise: 99_900, chargePaise: 4_900, blockedPincodes: [] },
  cod: { enabled: false, feePaise: 0, maxOrderPaise: 300_000 },
  returns: { days: 7, openedAccepted: false, customerPaysReturn: false },
  seller: { legalName: "", address: "", stateCode: "32", gstin: "", email: "", phone: "", invoicePrefix: "ET" },
};
const GROUPS = Object.keys(DEFAULTS) as (keyof Settings)[];

export async function readSettings(db: Db | Prisma.TransactionClient): Promise<Settings> {
  const rows = await db.storeSetting.findMany({ where: { key: { in: GROUPS }, isActive: true } });
  const stored = (key: keyof Settings) => settingsShape[key].safeParse(rows.find((r) => r.key === key)?.value).data ?? DEFAULTS[key];
  return Object.fromEntries(GROUPS.map((key) => [key, stored(key)])) as Settings;
}

export async function saveSettings(db: Db, settings: Settings): Promise<Settings> {
  await db.$transaction(
    GROUPS.map((key) => db.storeSetting.upsert({ where: { key }, create: { key, value: settings[key] }, update: { value: settings[key], isActive: true } })),
  );
  return readSettings(db);
}
