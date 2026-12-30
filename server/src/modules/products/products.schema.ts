import { z } from "zod";
import { pageNumber } from "../../middleware/validate.js";

const text = (max: number) => z.string().trim().max(max);
const MAX_PAISE = 10_000_000; // Rs. 1,00,000: catches a price typed in paise twice over.
const paise = z.number().int().min(1).max(MAX_PAISE);

export const STOCK_REASONS = ["received", "correction", "damaged", "returned"] as const;

const variant = z
  .strictObject({
    /** Present for a pack that already exists. */
    id: z.uuid().optional(),
    sku: text(40).regex(/^[A-Z0-9][A-Z0-9-]*$/, "Use capital letters, digits and dashes."),
    name: text(80).min(1),
    pricePaise: paise,
    mrpPaise: paise,
    lowStockAt: z.number().int().min(0).max(100_000),
    weightGrams: z.number().int().min(1).max(50_000).nullable(),
  })
  .refine((v) => v.mrpPaise >= v.pricePaise, { path: ["pricePaise"], message: "The price cannot be above the MRP." });

export const productBody = z.object({
  name: text(120).min(1),
  descriptor: text(160),
  description: text(5_000),
  category: text(60).min(1),
  ingredients: z.array(z.strictObject({ name: text(120).min(1), dose: text(60) })).max(40),
  directions: text(1_000),
  warnings: text(2_000),
  faqs: z.array(z.strictObject({ question: text(200).min(1), answer: text(2_000).min(1) })).max(20),
  hsnCode: z.string().regex(/^(\d{4}|\d{6}|\d{8})$/, "An HSN code has 4, 6 or 8 digits.").nullable(),
  gstPercent: z.number().int().min(0).max(100).nullable(),
  fssaiLicence: z.string().regex(/^\d{14}$/, "An FSSAI licence number has 14 digits.").nullable(),
  manufacturer: text(300),
  countryOfOrigin: text(60),
  shelfLife: text(120),
  isLive: z.boolean(),
  isSample: z.boolean(),
  position: z.number().int().min(0).max(10_000),
  variants: z
    .array(variant)
    .min(1)
    .max(20)
    .refine((list) => new Set(list.map((v) => v.sku)).size === list.length, "Each pack needs its own SKU."),
});
export type ProductBody = z.infer<typeof productBody>;

export const idParams = z.object({ id: z.uuid() });
const slug = z.string().max(140).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const slugParams = z.object({ slug });

/** One page of the shop. `slugs` asks for those products instead, in that order. */
export const shopQuery = z.object({
  q: text(80).default(""),
  category: slug.optional(),
  sort: z.enum(["featured", "price-low", "price-high"]).default("featured"),
  page: pageNumber,
  slugs: z.string().max(4_000).transform((s) => s.split(",")).pipe(z.array(slug).max(24)).optional(),
});
export type ShopQuery = z.output<typeof shopQuery>;

export const imageBody = z.object({
  // Same shape as src/lib/media-path.ts, without videos.
  mediaKey: z.string().regex(/^uploads\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif)$/),
  alt: text(200),
});

export const stockBody = z.object({
  delta: z.number().int().min(-100_000).max(100_000).refine((n) => n !== 0, "Enter a number other than zero."),
  reason: z.enum(STOCK_REASONS),
  note: text(300),
});
