/** 119900 → "Rs. 1,199", as on the site (src/lib/catalogue.ts). `always` keeps the paise, for invoices. */
export function rupees(paise: number, always = false): string {
  const digits = always || paise % 100 ? 2 : 0;
  return `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
