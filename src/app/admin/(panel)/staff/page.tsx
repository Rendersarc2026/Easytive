import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listStaff, type StaffAccount } from "@/data/staff";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";
import { AccountForms, AddAccount } from "./staff-forms";

export const metadata: Metadata = { title: "Staff" };

const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function StaffPage() {
  const owner = await requireOwner();
  if (!SHOP_ENABLED) notFound();
  const accounts = await listStaff();
  const off = accounts.filter((a) => !a.isActive);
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
          {list(accounts.filter((a) => a.isActive))}
          {off.length > 0 && (
            <details>
              <summary>Switched off ({off.length})</summary>
              {list(off)}
            </details>
          )}
        </div>
      </div>
    </>
  );
}
