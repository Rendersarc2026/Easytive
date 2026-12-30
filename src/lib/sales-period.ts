// The days a sales report covers, by the clock in India.

export type Period = { from: string; to: string };
const DAY = 86_400_000;
const LONGEST_DAYS = 366;

const india = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" });
const shift = (day: string, days: number) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);
const isDay = (text: unknown): text is string => typeof text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && shift(text, 0) === text;

export function presets(now: number): (Period & { label: string })[] {
  const to = india.format(now);
  const month = `${to.slice(0, 7)}-01`;
  const lastOfPrevious = shift(month, -1);
  return [
    { label: "This month", from: month, to },
    { label: "Last month", from: `${lastOfPrevious.slice(0, 7)}-01`, to: lastOfPrevious },
    { label: "Last 7 days", from: shift(to, -6), to },
    { label: "Today", from: to, to },
  ];
}

/** What the address asks for, or this month. `problem` when it asked for something else. */
export function readPeriod(from: unknown, to: unknown, now: number): Period & { problem: string | null } {
  const fallback = presets(now)[0];
  if (from === undefined && to === undefined) return { from: fallback.from, to: fallback.to, problem: null };
  const days = isDay(from) && isDay(to) ? (Date.parse(to) - Date.parse(from)) / DAY + 1 : 0;
  if (days >= 1 && days <= LONGEST_DAYS) return { from: from as string, to: to as string, problem: null };
  return { from: fallback.from, to: fallback.to, problem: "Choose a first and last day, up to a year apart. This month is shown instead." };
}
