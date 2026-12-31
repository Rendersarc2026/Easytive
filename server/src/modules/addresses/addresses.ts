import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import { customerOf } from "../../middleware/shopper.js";
import { endpoint } from "../../middleware/validate.js";
import { pinMatchesState } from "../../shared/pincodes.js";
import { STATES } from "../../shared/states.js";
import { idParams } from "../products/products.schema.js";

const MAX_ADDRESSES = 20;
/** What couriers' labels and the invoice can print: Latin letters, digits and everyday marks. */
const PRINTABLE = /^[\u0020-\u007e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d]*$/;
const text = (max: number) => z.string().trim().max(max).regex(PRINTABLE, "Use English letters, so the courier can read it.");

const addressFields = {
  fullName: text(80).min(1),
  // People type +91 98765 43210, 098765 43210 or 98765-43210.
  phone: z
    .string()
    .max(20)
    .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number.")),
  line1: text(120).min(1),
  line2: text(120),
  city: text(60).min(1),
  stateCode: z.string().refine((code) => Object.hasOwn(STATES, code), "Choose a state."),
  // Often written 682 001.
  pincode: z.string().max(12).transform((s) => s.replace(/\s/g, "")).pipe(z.string().regex(/^[1-9]\d{5}$/, "A PIN code has 6 digits.")),
};
const stateFits = (a: { pincode: string; stateCode: string }) => pinMatchesState(a.pincode, a.stateCode);
const wrongState = { path: ["pincode"], message: "This PIN code is not in that state. Check both." };

/** A delivery address, as the order form sends it. */
export const deliveryAddress = z.strictObject(addressFields).refine(stateFits, wrongState);
export type DeliveryAddress = z.output<typeof deliveryAddress>;
const addressBody = z.object({ ...addressFields, isDefault: z.boolean().default(false) }).refine(stateFits, wrongState);

async function list(db: Db, customerId: string) {
  const { defaultAddressId, addresses } = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    select: {
      defaultAddressId: true,
      addresses: { where: { isActive: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, fullName: true, phone: true, line1: true, line2: true, city: true, stateCode: true, pincode: true } },
    },
  });
  return addresses.map((a) => ({ ...a, isDefault: a.id === defaultAddressId })).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** Runs one change at a time per customer, so the default always points at an address in use. */
async function change(db: Db, customerId: string, work: (tx: Prisma.TransactionClient) => Promise<void>) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`select 1 from shop.customer where id = ${customerId}::uuid for update`;
    await work(tx);
    const current = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { defaultAddress: { select: { isActive: true } } } });
    if (!current.defaultAddress?.isActive) {
      const next = await tx.address.findFirst({ where: { customerId, isActive: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
      await tx.customer.update({ where: { id: customerId }, data: { defaultAddressId: next?.id ?? null } });
    }
  });
  return list(db, customerId);
}

const missing = () => new ApiError(404, "not_found", "Address not found.");

async function add(db: Db, customerId: string, data: DeliveryAddress, isDefault: boolean) {
  return change(db, customerId, async (tx) => {
    if ((await tx.address.count({ where: { customerId, isActive: true } })) >= MAX_ADDRESSES) throw new ApiError(409, "too_many", `You can save up to ${MAX_ADDRESSES} addresses.`);
    const { id } = await tx.address.create({ data: { ...data, customerId }, select: { id: true } });
    if (isDefault) await tx.customer.update({ where: { id: customerId }, data: { defaultAddressId: id } });
  });
}

/** Keeps an address typed at checkout, unless the account has it already or has no room. */
export async function rememberAddress(db: Db, customerId: string, data: DeliveryAddress): Promise<void> {
  const where = { customerId, isActive: true };
  if ((await db.address.findFirst({ where: { ...where, ...data }, select: { id: true } })) || (await db.address.count({ where })) >= MAX_ADDRESSES) return;
  await add(db, customerId, data, false);
}

export function addressRoutes(db: Db): Router {
  const router = Router();
  router.get("/", endpoint({}, async (_input, _req, res) => void res.json({ addresses: await list(db, customerOf(res).id) })));
  router.post(
    "/",
    endpoint({ body: addressBody }, async ({ body: { isDefault, ...data } }, _req, res) => {
      const addresses = await add(db, customerOf(res).id, data, isDefault);
      res.status(201).json({ addresses });
    }),
  );
  router.put(
    "/:id",
    endpoint({ params: idParams, body: addressBody }, async ({ params: { id }, body: { isDefault, ...data } }, _req, res) => {
      const { id: customerId } = customerOf(res);
      const addresses = await change(db, customerId, async (tx) => {
        const { count } = await tx.address.updateMany({ where: { id, customerId, isActive: true }, data });
        if (!count) throw missing();
        if (isDefault) await tx.customer.update({ where: { id: customerId }, data: { defaultAddressId: id } });
      });
      res.json({ addresses });
    }),
  );
  router.delete(
    "/:id",
    endpoint({ params: idParams }, async ({ params: { id } }, _req, res) => {
      const { id: customerId } = customerOf(res);
      const addresses = await change(db, customerId, async (tx) => {
        const { count } = await tx.address.updateMany({ where: { id, customerId, isActive: true }, data: { isActive: false } });
        if (!count) throw missing();
      });
      res.json({ addresses });
    }),
  );
  return router;
}
