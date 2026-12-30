import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { endpoint } from "../../middleware/validate.js";
import { STANDING } from "../orders/holds.js";

const PAGE = 50;
const listQuery = z.object({ q: z.string().trim().max(100).default(""), page: z.coerce.number().int().min(1).max(10_000).default(1) });

type Row = { email: string; name: string; hasAccount: boolean; orders: number; spentPaise: number; lastOrderAt: Date | null };

/**
 * One line for each email address: accounts, and guests known from an order.
 * A guest's address is only what they typed, so this is for looking up, never
 * for deciding who may see something.
 */
async function listCustomers(db: Db, { q, page }: z.output<typeof listQuery>) {
  const like = `%${q.replace(/\s+/g, " ").replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db.$queryRaw<Row[]>`
    with bought as (
      select email, (array_agg(full_name order by number desc))[1] as name, max(created_at) as last,
        count(*) filter (where status = any(${STANDING}))::int as orders,
        coalesce(sum(total_paise) filter (where status = any(${STANDING})), 0)::float8 as spent
      from shop."order" where is_active and confirmed_at is not null group by email
    )
    select coalesce(c.email, b.email) as email, coalesce(c.name, b.name) as name, c.id is not null as "hasAccount",
      coalesce(b.orders, 0) as orders, coalesce(b.spent, 0) as "spentPaise", b.last as "lastOrderAt"
    from bought b full join (select * from shop.customer where is_active) c on c.email = b.email
    where coalesce(c.email, b.email) ilike ${like} or c.name ilike ${like} or b.name ilike ${like}
    order by coalesce(b.last, c.created_at) desc, 1
    limit ${PAGE + 1} offset ${(page - 1) * PAGE}`;
  return { customers: rows.slice(0, PAGE), more: rows.length > PAGE };
}

/** Mounted behind requireAdmin. */
export function customerRoutes(db: Db): Router {
  const router = Router();
  router.get("/customers", endpoint({ query: listQuery }, async ({ query }, _req, res) => void res.json(await listCustomers(db, query))));
  return router;
}
