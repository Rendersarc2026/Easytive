import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { Prisma } from "../../generated/prisma/client.js";
import { endpoint, pageNumber, pageSize } from "../../middleware/validate.js";
import { pageOf, skipped } from "../../shared/pages.js";
import { STATES } from "../../shared/states.js";
import { invoiceLines } from "../invoices/pdf.js";
import { orderCode, STANDING } from "../orders/holds.js";
import { settingsShape } from "../settings/settings.service.js";

// Sales belong to the day an order was confirmed, by the clock in India.

const DAY = 86_400_000;
const LONGEST_DAYS = 366;
const dayStart = (day: string) => Date.parse(`${day}T00:00:00+05:30`);
const dates = { from: z.iso.date(), to: z.iso.date() };
const sensible = ({ from, to }: { from: string; to: string }, ctx: z.RefinementCtx) => {
  const days = (dayStart(to) - dayStart(from)) / DAY + 1;
  if (days < 1 || days > LONGEST_DAYS) ctx.addIssue({ code: "custom", path: ["to"], message: "Choose up to a year, ending on or after the first day." });
};
const period = z.object(dates).superRefine(sensible);
/** The two tables have pages of their own. */
const salesQuery = z.object({ ...dates, productsPage: pageNumber, daysPage: pageNumber, size: pageSize }).superRefine(sensible);
type Period = z.output<typeof period>;
const between = ({ from, to }: Period) => ({ start: new Date(dayStart(from)), end: new Date(dayStart(to) + DAY) });

type Sums = { orders: number; salesPaise: number; discountPaise: number; shippingPaise: number; cashFeePaise: number; onlinePaise: number; cashPaise: number; cashDuePaise: number; cancelledOrders: number; cancelledPaise: number };

async function sales(db: Db, { from, to, productsPage, daysPage, size }: z.output<typeof salesQuery>) {
  const { start, end } = between({ from, to });
  const sold = Prisma.sql`o.is_active and o.status = any(${STANDING}) and o.confirmed_at >= ${start} and o.confirmed_at < ${end}`;
  const [[sums], [counts]] = await Promise.all([
    db.$queryRaw<Sums[]>`
      with o as (select *, status = any(${STANDING}) as sold from shop."order" where is_active and confirmed_at >= ${start} and confirmed_at < ${end})
      select count(*) filter (where sold)::int as "orders",
        coalesce(sum(total_paise) filter (where sold), 0)::float8 as "salesPaise",
        coalesce(sum(discount_paise) filter (where sold), 0)::float8 as "discountPaise",
        coalesce(sum(shipping_paise) filter (where sold), 0)::float8 as "shippingPaise",
        coalesce(sum(cod_fee_paise) filter (where sold), 0)::float8 as "cashFeePaise",
        coalesce(sum(total_paise) filter (where sold and method = 'razorpay'), 0)::float8 as "onlinePaise",
        coalesce(sum(total_paise) filter (where sold and method = 'cod'), 0)::float8 as "cashPaise",
        coalesce(sum(total_paise) filter (where sold and method = 'cod' and payment_status = 'unpaid'), 0)::float8 as "cashDuePaise",
        count(*) filter (where not sold)::int as "cancelledOrders",
        coalesce(sum(total_paise) filter (where not sold), 0)::float8 as "cancelledPaise"
      from o`,
    db.$queryRaw<{ days: number; products: number }[]>`
      select (select count(distinct (o.confirmed_at at time zone 'Asia/Kolkata')::date)::int from shop."order" o where ${sold}) as days,
        (select count(distinct i.variant_id)::int from shop.order_item i join shop."order" o on o.id = i.order_id where ${sold}) as products`,
  ]);
  const [daysAt, productsAt] = [pageOf(counts!.days, { page: daysPage, size }), pageOf(counts!.products, { page: productsPage, size })];
  const [days, products] = await Promise.all([
    db.$queryRaw<{ day: string; orders: number; paise: number }[]>`
      select to_char(o.confirmed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, count(*)::int as orders, sum(o.total_paise)::float8 as paise
      from shop."order" o where ${sold}
      group by 1 order by 1 desc limit ${size} offset ${skipped(daysAt)}`,
    db.$queryRaw<{ name: string; packName: string; quantity: number; paise: number }[]>`
      select (array_agg(i.name order by o.number desc))[1] as name, (array_agg(i.pack_name order by o.number desc))[1] as "packName",
        sum(i.quantity)::int as quantity, sum(i.quantity * i.unit_price_paise - i.discount_paise)::float8 as paise
      from shop.order_item i join shop."order" o on o.id = i.order_id
      where ${sold}
      group by i.variant_id order by paise desc, i.variant_id limit ${size} offset ${skipped(productsAt)}`,
  ]);
  return { from, to, ...sums!, days: { rows: days, ...daysAt }, products: { rows: products, ...productsAt } };
}

/** For spreadsheets. A cell that would run as a formula gets a quote mark in front, which shows it as text. */
export function csv(rows: string[][]): string {
  const cell = (text: string) => {
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  // The mark at the start tells Excel the file is UTF-8.
  return `\uFEFF${rows.map((r) => `${r.map(cell).join(",")}\r\n`).join("")}`;
}

const rupees = (paise: number) => (paise / 100).toFixed(2);
const indiaDay = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone: "Asia/Kolkata" });
const HEADINGS = ["Invoice date", "Invoice number", "Invoice type", "Order", "Order status", "Payment", "Payment status", "Customer", "Place of supply", "State code", "Item", "HSN", "Quantity", "GST %", "Price", "Discount", "Before tax", "CGST", "SGST", "IGST", "Total"];

/** One row for each line of each invoice, worked out exactly as the PDF is. */
async function accountantFile(db: Db, asked: Period): Promise<string> {
  const { start, end } = between(asked);
  const orders = await db.order.findMany({ where: { isActive: true, confirmedAt: { gte: start, lt: end }, invoice: { isNot: null } }, orderBy: { number: "asc" }, include: { items: { orderBy: { position: "asc" } }, invoice: true } });
  const rows = orders.flatMap((o) => {
    const { stateCode } = settingsShape.seller.parse(o.invoice!.seller);
    const about = [indiaDay.format(o.confirmedAt!), o.invoice!.number, o.invoice!.series === "sample" ? "Sample" : "Tax invoice", orderCode(o.number), o.status[0]!.toUpperCase() + o.status.slice(1), o.method === "cod" ? "Cash on delivery" : "Online", o.paymentStatus.replace("_", " "), o.fullName, STATES[o.stateCode] ?? "", o.stateCode];
    return invoiceLines(o, stateCode).map((l) => [...about, l.name, l.hsn, l.quantity, l.percent === null ? "" : String(l.percent), ...[l.grossPaise, l.discountPaise, l.taxablePaise, l.cgstPaise, l.sgstPaise, l.igstPaise, l.amountPaise].map(rupees)]);
  });
  return csv([HEADINGS, ...rows]);
}

/** Mounted behind requireAdmin. */
export function reportRoutes(db: Db): Router {
  const router = Router();
  router.get("/sales", endpoint({ query: salesQuery }, async ({ query }, _req, res) => void res.json({ sales: await sales(db, query) })));
  router.get(
    "/sales.csv",
    endpoint({ query: period }, async ({ query }, _req, res) => {
      const text = await accountantFile(db, query);
      res.type("text/csv").attachment(`easytive-sales-${query.from}-to-${query.to}.csv`).send(text);
    }),
  );
  return router;
}
