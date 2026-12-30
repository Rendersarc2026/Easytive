import type { Db } from "../../db.js";
import { ApiError } from "../../middleware/errors.js";
import type { Tx } from "../orders/holds.js";

// Customers an owner has blocked: no signing in and no new orders. Orders they
// already have go on as before, and can still be cancelled, returned and refunded.

export const isBlocked = async (db: Db | Tx, email: string): Promise<boolean> => (await db.blockedEmail.count({ where: { email, isActive: true } })) > 0;

/** Only for an address already in the customer list. A block also ends every session and unused email link. */
export async function setBlocked(db: Db, email: string, blocked: boolean, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({ where: { email }, select: { id: true } });
    if (!customer && !(await tx.order.count({ where: { email } }))) throw new ApiError(404, "not_found", "Customer not found.");
    await tx.blockedEmail.upsert({ where: { email }, create: { email, actorId, isActive: blocked }, update: { actorId, isActive: blocked } });
    if (!blocked) return;
    if (customer) await tx.customerSession.updateMany({ where: { customerId: customer.id, isActive: true }, data: { isActive: false } });
    await tx.emailLink.updateMany({ where: { email, usedAt: null, isActive: true }, data: { isActive: false } });
  });
}
