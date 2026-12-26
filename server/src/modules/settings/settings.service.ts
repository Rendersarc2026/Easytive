import { z } from "zod";
import type { Db } from "../../db.js";

// Store rules kept in store_setting. No row, or one that makes no sense, means the default.

const delivery = z.object({ freeFromPaise: z.number().int().min(0) });

/** Orders of this much or more are delivered free. Rs. 999 is the client's rule. */
export async function deliverySetting(db: Db): Promise<z.infer<typeof delivery>> {
  const row = await db.storeSetting.findFirst({ where: { key: "delivery", isActive: true } });
  return delivery.safeParse(row?.value).data ?? { freeFromPaise: 99_900 };
}
