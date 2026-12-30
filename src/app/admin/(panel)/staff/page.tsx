import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listStaff, type StaffAccount } from "@/data/staff";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";
import { askedPage, Pager } from "../pager";
import { AccountForms, AddAccount } from "./staff-forms";

export const metadata: Metadata = { title: "Staff" };

const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function StaffPage({ searchParams }: PageProps<"/admin/staff">) {
  const owner = await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const asked = await searchParams;
  const [{ accounts, ...page }, { accounts: off, ...offPage }] = await Promise.all([listStaff(true, Number(askedPage(asked.page))), listStaff(false, Number(askedPage(asked.off)))]);
  const list = (some: StaffAccount[]) => (
    <ul className="pa-accounts">
      {some.map(({ id, email, access, isActive, isWaiting, lastLoginAt }) => (
        <li key={id}>
          <div>
            <strong>{email}</strong>
            <p>
              {isActive && (access === "owner" ? "Owner. " : "Staff. ")}
              {lastLoginAt ? `Last signed in ${when.format(lastLoginAt)}.` : "Never signed in."}
              {isActive && isWaiting && " Still on a temporary password."}
            </p>
          </div>
          {id === owner.id ? <p>This is you</p> : <AccountForms account={{ id, email, access, isActive }} />}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <header className="bp-head">
        <h1>Staff</h1>
      </header>
      <div className="a-cards">
        <div className="a-card">
          <h2>Add a person</h2>
          <AddAccount />
        </div>
        <div className="a-card">
          <h2>People</h2>
          {list(accounts)}
          <Pager of="people" {...page} link={(n) => `/admin/staff?page=${n}`} />
          {off.length > 0 && (
            <details open={asked.off !== undefined}>
              <summary>Switched off ({offPage.total})</summary>
              {list(off)}
              <Pager of="switched off accounts" {...offPage} link={(n) => `/admin/staff?off=${n}`} stay />
            </details>
          )}
        </div>
      </div>
    </>
  );
}
