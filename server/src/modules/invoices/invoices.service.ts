import type { Prisma } from "../../generated/prisma/client.js";
import { readSettings } from "../settings/settings.service.js";
import { financialYear, invoiceNumber } from "./tax.js";

type Item = { hsnCode: string | null; gstPercent: number | null; isSample: boolean };

/** Gives a confirmed order its invoice number. Call once, inside the confirming transaction. */
export async function issueInvoice(tx: Prisma.TransactionClient, order: { id: string; items: Item[] }): Promise<void> {
  const { seller } = await readSettings(tx);
  const complete = seller.legalName && seller.address && seller.gstin && order.items.every((i) => i.hsnCode && i.gstPercent !== null && !i.isSample);
  const series = complete ? "real" : "sample";
  const year = financialYear(new Date());
  // One at a time per series, held until commit: no number is skipped or used twice.
  await tx.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${`invoice/${series}/${year}`}, 0))`;
  const last = await tx.invoice.aggregate({ where: { series, financialYear: year }, _max: { sequence: true } });
  const sequence = (last._max.sequence ?? 0) + 1;
  await tx.invoice.create({ data: { orderId: order.id, series, financialYear: year, sequence, number: invoiceNumber(complete ? seller.invoicePrefix : "TEST", year, sequence), seller } });
}
