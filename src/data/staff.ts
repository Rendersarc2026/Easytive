// Admin accounts, managed by owners. A new or reset account gets a temporary
// password, shown once to the owner, and must choose its own when it signs in.

import "server-only";
import { cookies } from "next/headers";
import { audit, requireOwner, type Access } from "@/lib/auth";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword } from "@/lib/password";
import { readRows, ROWS_COOKIE } from "@/lib/rows";
import { SHOP_ENABLED } from "@/lib/shop";
import { pageOf, skipped, type Page } from "../../server/src/shared/pages";

export type StaffAccount = { id: string; email: string; access: Access; isActive: boolean; isWaiting: boolean; lastLoginAt: Date | null };

/** One page of the accounts that are on, or of those switched off. */
export async function listStaff(isActive: boolean, asked: number): Promise<{ accounts: StaffAccount[] } & Page> {
  await requireOwner();
  const sql = db();
  const [{ total }] = await sql<[{ total: number }]>`select count(*)::int as total from easytive.admin_users where is_active = ${isActive}`;
  const page = pageOf(total, { page: asked, size: readRows((await cookies()).get(ROWS_COOKIE)?.value) });
  const accounts = await sql<StaffAccount[]>`
    select id, email, access, is_active as "isActive", must_change_password as "isWaiting", last_login_at as "lastLoginAt"
    from easytive.admin_users where is_active = ${isActive} order by access, email limit ${page.size} offset ${skipped(page)}`;
  return { accounts, ...page };
}

/** The temporary password, or null when nothing was added: the address already has an account. */
export async function addStaff(email: string, access: Access): Promise<string | null> {
  const owner = await requireOwner();
  if (!SHOP_ENABLED) return null;
  const password = generateTempPassword();
  const hash = await hashPassword(password);
  const [added] = await db()`
    insert into easytive.admin_users (email, password_hash, must_change_password, temp_password_expires_at, access)
    select ${email}, ${hash}, true, now() + interval '72 hours', ${access}
    from easytive.admin_users where id = ${owner.id} and is_active and access = 'owner' -- still an owner
    on conflict (email) do nothing returning id`;
  if (!added) return null;
  await audit("user.create", owner.id, { target: email, access });
  return password;
}

export type StaffChange = "make_owner" | "make_staff" | "switch_off" | "new_password";

/**
 * One change to someone else's account. Owners can't change their own, and only
 * a current owner gets through, so there is always at least one left.
 * `new_password` also switches the account back on.
 */
export async function changeStaff(id: string, change: StaffChange): Promise<{ ok: boolean; password?: string }> {
  const owner = await requireOwner();
  if (!SHOP_ENABLED || id === owner.id) return { ok: false };
  const password = change === "new_password" ? generateTempPassword() : undefined;
  const hash = password && (await hashPassword(password));
  const email = await db().begin(async (tx) => {
    // Locked in one order, so two owners can't switch each other off at the same moment.
    const owners = await tx<{ id: string }[]>`select id from easytive.admin_users where is_active and access = 'owner' order by id for update`;
    if (!owners.some((o) => o.id === owner.id)) return null;
    const [row] =
      change === "new_password"
        ? await tx<{ email: string }[]>`
            update easytive.admin_users set password_hash = ${hash!}, must_change_password = true, temp_password_expires_at = now() + interval '72 hours', password_changed_at = now(), is_active = true
            where id = ${id} returning email`
        : change === "switch_off"
          ? await tx<{ email: string }[]>`update easytive.admin_users set is_active = false where id = ${id} returning email`
          : await tx<{ email: string }[]>`update easytive.admin_users set access = ${change === "make_owner" ? "owner" : "staff"} where id = ${id} returning email`;
    if (!row) return null;
    if (change === "new_password" || change === "switch_off") await tx`update easytive.admin_sessions set is_active = false where user_id = ${id} and is_active`;
    return row.email;
  });
  if (!email) return { ok: false };
  await audit(`user.${change}`, owner.id, { target: email });
  return { ok: true, password };
}
