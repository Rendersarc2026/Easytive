// Puts values into a text from the dictionaries. No imports: server components,
// client components and the tests all use this file.

const ARABIC = /[\u0600-\u06ff]/;
/** Invisible marks that keep a value's own reading order. Without them "60 capsules" in Arabic text shows as "capsules 60". */
const isolate = (value: string) => `\u2068${value}\u2069`;

/** "Order {number}" with { number: "ET10001" } → "Order ET10001". */
export function fill(text: string, values: Record<string, string | number>): string {
  const isArabic = ARABIC.test(text);
  return text.replace(/\{(\w+)\}/g, (all, name: string) => {
    if (!Object.hasOwn(values, name)) return all;
    const value = values[name];
    return typeof value === "string" && isArabic ? isolate(value) : String(value);
  });
}

/** One text for each plural form the language has: two in English, six in Arabic. `{n}` is the number. */
export type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export const plural = (lang: string, forms: Forms, n: number): string => fill(forms[new Intl.PluralRules(lang).select(n)] ?? forms.other, { n });
