import PDFDocument from "pdfkit";
import type { Db } from "../../db.js";
import { rupees } from "../../lib/rupees.js";
import { ApiError } from "../../middleware/errors.js";
import { STATES } from "../../shared/states.js";
import { orderCode } from "../orders/holds.js";
import { settingsShape } from "../settings/settings.service.js";
import { splitTax, type Tax } from "./tax.js";

export type InvoiceLine = { name: string; hsn: string; quantity: string; percent: number | null; grossPaise: number; discountPaise: number; amountPaise: number } & Tax;

type Order = {
  stateCode: string;
  shippingPaise: number;
  codFeePaise: number;
  items: { name: string; packName: string; hsnCode: string | null; gstPercent: number | null; quantity: number; unitPricePaise: number; discountPaise: number }[];
};

/**
 * The invoice's rows. Delivery and the cash-on-delivery fee are part of the
 * same supply, so they carry the highest rate among the goods. A rate nobody
 * has entered yet shows no tax, and the invoice is then a sample.
 */
export function invoiceLines(order: Order, sellerState: string): InvoiceLine[] {
  const same = order.stateCode === sellerState;
  const line = (name: string, hsn: string | null, quantity: string, percent: number | null, grossPaise: number, discountPaise = 0): InvoiceLine => {
    const amountPaise = grossPaise - discountPaise;
    return { name, hsn: hsn ?? "", quantity, percent, grossPaise, discountPaise, amountPaise, ...splitTax(amountPaise, percent ?? 0, same) };
  };
  const rates = order.items.map((i) => i.gstPercent);
  const top = rates.some((r) => r === null) ? null : Math.max(...(rates as number[]));
  return [
    ...order.items.map((i) => line(`${i.name}, ${i.packName}`, i.hsnCode, String(i.quantity), i.gstPercent, i.unitPricePaise * i.quantity, i.discountPaise)),
    ...(order.shippingPaise ? [line("Delivery", null, "", top, order.shippingPaise)] : []),
    ...(order.codFeePaise ? [line("Cash on delivery fee", null, "", top, order.codFeePaise)] : []),
  ];
}

/** The built-in PDF fonts know Western letters only; anything else would print as rubbish. */
const printable = (text: string) => text.replaceAll("₹", "Rs. ").replace(/[^\u0020-\u007e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d]/g, "?");

/** One row for each line typed. */
export const printableLines = (text: string) => text.split(/\r?\n/).map((line) => printable(line).trim()).filter(Boolean);

const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export async function invoicePdf(db: Db, orderId: string): Promise<{ pdf: Buffer; fileName: string }> {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { orderBy: { position: "asc" } }, invoice: true } });
  const { invoice } = order;
  if (!invoice) throw new ApiError(404, "no_invoice", "This order has no invoice yet.");
  const seller = settingsShape.seller.parse(invoice.seller);
  const lines = invoiceLines(order, seller.stateCode);
  const same = order.stateCode === seller.stateCode;
  const sample = invoice.series === "sample";
  const sum = (key: keyof Tax | "amountPaise") => lines.reduce((total, l) => total + l[key], 0);

  const doc = new PDFDocument({ size: "A4", margin: 42, info: { Title: `Invoice ${invoice.number}`, Author: "Easytive" } });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const [left, right] = [42, doc.page.width - 42];
  const width = right - left;
  const bold = () => doc.font("Helvetica-Bold");
  const plain = () => doc.font("Helvetica");
  const block = (title: string, rows: string[], x: number, y: number, w: number) => {
    bold().fontSize(9).text(title, x, y, { width: w });
    plain().fontSize(9);
    for (const row of rows.flatMap(printableLines)) doc.text(row, { width: w });
    return doc.y;
  };

  bold().fontSize(20).text("easytive", left, 42);
  doc.fontSize(13).text(sample ? "SAMPLE INVOICE" : "Tax invoice", left, 46, { width, align: "right" });
  let y = 84;
  if (sample) {
    plain().fontSize(9).fillColor("#96301f").text("Sample only. This is not a valid tax invoice: company, GST or product details are missing, or the products are samples.", left, y, { width });
    doc.fillColor("#000000");
    y = doc.y + 12;
  }
  const half = width / 2 - 12;
  const state = (code: string) => `${STATES[code]} (${code})`;
  const a = block("Sold by", [seller.legalName || "[Company name]", seller.address || "[Company address]", `State: ${state(seller.stateCode)}`, `GSTIN: ${seller.gstin || "[GSTIN]"}`, seller.email, seller.phone], left, y, half);
  const b = block("Invoice", [`Number: ${invoice.number}`, `Date: ${date.format(invoice.createdAt)}`, `Order: ${orderCode(order.number)}`, `Payment: ${order.method === "cod" ? "cash on delivery" : "paid online"}`], left + width / 2, y, half);
  y = Math.max(a, b) + 14;
  y = block("Billed and delivered to", [order.fullName, order.line1, order.line2, `${order.city}, ${order.pincode}`, `Phone: +91 ${order.phone}`, `Place of supply: ${state(order.stateCode)}`], left, y, width) + 16;

  const columns: { title: string; w: number; value: (l: InvoiceLine) => string; right?: boolean }[] = [
    { title: "Item", w: 142, value: (l) => l.name },
    { title: "HSN", w: 48, value: (l) => l.hsn || "-" },
    { title: "Qty", w: 28, value: (l) => l.quantity, right: true },
    { title: "Price", w: 62, value: (l) => money(l.grossPaise), right: true },
    { title: "Discount", w: 56, value: (l) => (l.discountPaise ? money(l.discountPaise) : "-"), right: true },
    { title: "Before tax", w: 62, value: (l) => money(l.taxablePaise), right: true },
    { title: "GST", w: 44, value: (l) => (l.percent === null ? "not set" : `${l.percent}%`), right: true },
    { title: "Total", w: 69, value: (l) => money(l.amountPaise), right: true },
  ];
  const money = (paise: number) => rupees(paise, true).replace("Rs. ", "");
  const tableRow = (cells: string[]) => {
    const height = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: columns[i]!.w - 6 })));
    if (y + height > doc.page.height - 60) {
      doc.addPage();
      y = 42;
    }
    let x = left;
    cells.forEach((c, i) => {
      const { w, right: toRight } = columns[i]!;
      doc.text(c, x, y, { width: w - 6, align: toRight ? "right" : "left" });
      x += w;
    });
    y += height + 6;
    doc.moveTo(left, y - 3).lineTo(right, y - 3).lineWidth(0.5).strokeColor("#cccccc").stroke();
  };
  bold().fontSize(8.5);
  tableRow(columns.map((c) => c.title));
  plain();
  for (const l of lines) tableRow(columns.map((c) => printable(c.value(l))));

  const totals: [string, number][] = [
    ["Before tax", sum("taxablePaise")],
    ...((same ? [["CGST", sum("cgstPaise")], ["SGST", sum("sgstPaise")]] : [["IGST", sum("igstPaise")]]) as [string, number][]),
  ];
  if (y > doc.page.height - 190) {
    doc.addPage();
    y = 42;
  }
  y += 8;
  const total = (label: string, paise: number) => {
    doc.text(label, right - 240, y, { width: 130 });
    doc.text(rupees(paise, true), right - 110, y, { width: 104, align: "right" });
    y += 15;
  };
  doc.fontSize(9.5);
  for (const [label, paise] of totals) total(label, paise);
  bold();
  total("Total", sum("amountPaise"));
  plain().fontSize(8.5).text("Amounts are in Indian rupees. Prices include GST. Tax is not payable on reverse charge. This invoice was made by computer and needs no signature.", left, y + 14, { width });
  doc.end();
  return { pdf: await done, fileName: `Easytive-${invoice.number.replaceAll("/", "-")}.pdf` };
}
