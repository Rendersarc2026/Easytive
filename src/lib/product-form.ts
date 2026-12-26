// Reads the admin's product form into the body the store API takes, and turns
// saved values back into form text. The API checks everything again; the checks
// here exist to explain a mistake in the words the form uses.

export type VariantBody = { id?: string; sku: string; name: string; pricePaise: number; mrpPaise: number; lowStockAt: number; weightGrams: number | null };
export type ProductBody = {
  name: string;
  descriptor: string;
  description: string;
  category: string;
  ingredients: { name: string; dose: string }[];
  directions: string;
  warnings: string;
  faqs: { question: string; answer: string }[];
  hsnCode: string | null;
  gstPercent: number | null;
  fssaiLicence: string | null;
  manufacturer: string;
  countryOfOrigin: string;
  shelfLife: string;
  isLive: boolean;
  isSample: boolean;
  position: number;
  variants: VariantBody[];
};

/** "1,199.50" → 119950. Works on the digits, never on a decimal number, so nothing is lost to rounding. */
export function toPaise(text: string): number | null {
  const m = /^(?:Rs\.?|₹)?\s*(\d+)(?:\.(\d{1,2}))?$/i.exec(text.replaceAll(",", "").trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
export const toRupees = (paise: number) => (paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100));

export const ingredientsToText = (list: ProductBody["ingredients"]) => list.map((i) => (i.dose ? `${i.name} | ${i.dose}` : i.name)).join("\n");
export function parseIngredients(text: string): ProductBody["ingredients"] {
  return text
    .split("\n")
    .map((line) => {
      const [name, ...dose] = line.split("|");
      return { name: name.trim(), dose: dose.join("|").trim() };
    })
    .filter((i) => i.name);
}

export const faqsToText = (list: ProductBody["faqs"]) => list.map((f) => `${f.question}\n${f.answer.replace(/\n{2,}/g, "\n")}`).join("\n\n");
/** Null when a question has no answer under it. */
export function parseFaqs(text: string): ProductBody["faqs"] | null {
  const list = text
    .replaceAll("\r", "")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [question, ...answer] = block.split("\n");
      return { question: question.trim(), answer: answer.join("\n").trim() };
    });
  return list.every((f) => f.answer) ? list : null;
}

const VARIANT_FIELDS = ["id", "sku", "name", "price", "mrp", "lowStockAt", "weightGrams"] as const;

export function readProductForm(fd: FormData): { body: ProductBody } | { problem: string } {
  const text = (key: string) => String(fd.get(key) ?? "").replaceAll("\r", "").trim();
  /** Blank gives `blank`; anything but a whole number gives NaN. */
  const whole = (value: string, blank: number | null) => (value === "" ? blank : /^\d+$/.test(value) ? Number(value) : NaN);

  if (!text("name")) return { problem: "Add a product name." };
  if (!text("category")) return { problem: "Add a category." };
  const faqs = parseFaqs(text("faqs"));
  if (!faqs) return { problem: "Each question needs its answer on the line below, with a blank line before the next question." };
  const gstPercent = whole(text("gstPercent"), null);
  if (Number.isNaN(gstPercent)) return { problem: "GST must be a whole number, such as 5 or 18, or left blank." };
  const position = whole(text("position"), 0)!;
  if (Number.isNaN(position)) return { problem: "Position must be a whole number." };

  const columns = VARIANT_FIELDS.map((f) => fd.getAll(`variant.${f}`).map((v) => String(v).trim()));
  const rows = (columns[0] ?? []).map((_, i) => Object.fromEntries(VARIANT_FIELDS.map((f, c) => [f, columns[c][i] ?? ""])) as Record<(typeof VARIANT_FIELDS)[number], string>);
  const variants: VariantBody[] = [];
  for (const row of rows) {
    if (!Object.values(row).some(Boolean)) continue;
    const label = row.name || row.sku || "One pack";
    if (!row.name || !row.sku) return { problem: "Each pack needs a name and a SKU." };
    const pricePaise = toPaise(row.price);
    const mrpPaise = toPaise(row.mrp);
    if (!pricePaise || !mrpPaise) return { problem: `${label}: type the price and MRP in rupees, such as 1199 or 1199.50.` };
    if (pricePaise > mrpPaise) return { problem: `${label}: the price cannot be above the MRP.` };
    const lowStockAt = whole(row.lowStockAt, 10)!;
    const weightGrams = whole(row.weightGrams, null);
    if (Number.isNaN(lowStockAt) || Number.isNaN(weightGrams)) return { problem: `${label}: the low-stock level and weight must be whole numbers.` };
    variants.push({ ...(row.id && { id: row.id }), sku: row.sku.toUpperCase(), name: row.name, pricePaise, mrpPaise, lowStockAt, weightGrams });
  }
  if (!variants.length) return { problem: "Add at least one pack with a price." };

  return {
    body: {
      name: text("name"),
      descriptor: text("descriptor"),
      description: text("description"),
      category: text("category"),
      ingredients: parseIngredients(text("ingredients")),
      directions: text("directions"),
      warnings: text("warnings"),
      faqs,
      hsnCode: text("hsnCode") || null,
      gstPercent,
      fssaiLicence: text("fssaiLicence") || null,
      manufacturer: text("manufacturer"),
      countryOfOrigin: text("countryOfOrigin"),
      shelfLife: text("shelfLife"),
      isLive: fd.get("isLive") === "on",
      isSample: fd.get("isSample") === "on",
      position,
      variants,
    },
  };
}

/** Reasons for a stock change, as shown in the admin. Each one fixes the direction, so the history can't say "received" for stock that left. */
export const STOCK_REASONS = [
  { value: "received", label: "New stock received (adds)", reason: "received", sign: 1 },
  { value: "returned", label: "Customer return (adds)", reason: "returned", sign: 1 },
  { value: "damaged", label: "Damaged or expired (removes)", reason: "damaged", sign: -1 },
  { value: "correction-up", label: "Count corrected (adds)", reason: "correction", sign: 1 },
  { value: "correction-down", label: "Count corrected (removes)", reason: "correction", sign: -1 },
] as const;

export function readStockForm(fd: FormData): { delta: number; reason: string; note: string } | null {
  const count = String(fd.get("count") ?? "").trim();
  const choice = STOCK_REASONS.find((r) => r.value === fd.get("reason"));
  if (!choice || !/^\d{1,6}$/.test(count) || Number(count) === 0) return null;
  return { delta: choice.sign * Number(count), reason: choice.reason, note: String(fd.get("note") ?? "").trim().slice(0, 300) };
}
