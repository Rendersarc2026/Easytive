export type Tax = { taxablePaise: number; cgstPaise: number; sgstPaise: number; igstPaise: number };

/** The GST already inside a price: two equal halves within the seller's state, one amount outside it. */
export function splitTax(amountPaise: number, percent: number, sameState: boolean): Tax {
  const tax = (amountPaise * percent) / (100 + percent);
  const half = sameState ? Math.round(tax / 2) : 0;
  const igstPaise = sameState ? 0 : Math.round(tax);
  // A half can round up past a price of a paisa or two.
  const safeHalf = Math.min(half, Math.floor(amountPaise / 2));
  return { taxablePaise: amountPaise - 2 * safeHalf - igstPaise, cgstPaise: safeHalf, sgstPaise: safeHalf, igstPaise };
}

const INDIA_AHEAD_MS = 5.5 * 3_600_000;

/** "26-27" for April 2026 to March 2027, by the clock in India. */
export function financialYear(at: Date): string {
  const india = new Date(at.getTime() + INDIA_AHEAD_MS);
  const start = india.getUTCFullYear() - (india.getUTCMonth() < 3 ? 1 : 0);
  return [start, start + 1].map((y) => String(y % 100).padStart(2, "0")).join("-");
}

export const invoiceNumber = (prefix: string, year: string, sequence: number) => `${prefix}/${year}/${String(sequence).padStart(5, "0")}`;
