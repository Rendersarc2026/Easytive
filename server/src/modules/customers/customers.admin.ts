import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { adminId } from "../../middleware/admin-session.js";
import { endpoint, pageNumber, pageSize } from "../../middleware/validate.js";
import { Prisma } from "../../generated/prisma/client.js";
import { pageOf, skipped } from "../../shared/pages.js";
import { STANDING } from "../orders/holds.js";
import { setBlocked } from "./blocks.js";

const listQuery = z.object({ q: z.string().trim().max(100).default(""), page: pageNumber, size: pageSize });

const blockBody = z.object({ email: z.string().trim().toLowerCase().min(1).max(254), blocked: z.boolean() });

type Row = { email: string; name: string; hasAccount: boolean; isBlocked: boolean; orders: number; spentPaise: number; lastOrderAt: Date | null };

/**
 * One line for each email address: accounts, and guests known from an order.
 * A guest's address is only what they typed, so this is for looking up, never
 * for deciding who may see something.
 */
async function listCustomers(db: Db, { q, ...asked }: z.output<typeof listQuery>) {
  const like = `%${q.replace(/\s+/g, " ").replace(/[\\%_]/g, "\\$&")}%`;
  const found = Prisma.sql`
    with bought as (
      select email, (array_agg(full_name order by number desc))[1] as name, max(created_at) as last,
        count(*) filter (where status = any(${STANDING}))::int as orders,
        coalesce(sum(total_paise) filter (where status = any(${STANDING})), 0)::float8 as spent
      from shop."order" where is_active and confirmed_at is not null group by email
    ), found as (
    select coalesce(c.email, b.email) as email, coalesce(c.name, b.name) as name, c.id is not null as "hasAccount",
      coalesce(b.orders, 0) as orders, coalesce(b.spent, 0) as "spentPaise", b.last as "lastOrderAt", coalesce(b.last, c.created_at) as recent
    from bought b full join (select * from shop.customer where is_active) c on c.email = b.email
    where coalesce(c.email, b.email) ilike ${like} or c.name ilike ${like} or b.name ilike ${like}
    )`;
  const [count] = await db.$queryRaw<{ total: number }[]>`${found} select count(*)::int as total from found`;
  const page = pageOf(count!.total, asked);
  const customers = await db.$queryRaw<Row[]>`
    ${found} select email, name, "hasAccount", orders, "spentPaise", "lastOrderAt",
      exists (select from shop.blocked_email k where k.email = found.email and k.is_active) as "isBlocked"
    from found
    order by recent desc, email limit ${page.size} offset ${skipped(page)}`;
  return { customers, ...page };
}

/** Mounted behind requireAdmin. */
export function customerRoutes(db: Db): Router {
  const router = Router();
  router.get("/customers", endpoint({ query: listQuery }, async ({ query }, _req, res) => void res.json(await listCustomers(db, query))));
  // The address goes in the body, so it is never logged with the path.
  router.put(
    "/customers/block",
    endpoint({ body: blockBody }, async ({ body }, _req, res) => {
      await setBlocked(db, body.email, body.blocked, adminId(res));
      res.status(204).end();
    }),
  );
  return router;
}
