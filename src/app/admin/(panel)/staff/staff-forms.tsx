"use client";

import { useId } from "react";
import type { StaffAccount, StaffChange } from "@/data/staff";
import { Field, StayForm, TextField, type Confirm } from "../stay-form";
import type { IconName } from "../icons";
import { RowButton } from "../row-action";
import { addAccount, changeAccount } from "./actions";

export function AddAccount() {
  const accessId = useId();
  return (
    <StayForm action={addAccount} label="Add person" busy="Adding…" clear>
      <div className="a-grid2 even">
        <TextField name="email" label="Email" required max={254} />
        <Field id={accessId} label="Access" required>
          <select className="a-input" id={accessId} name="access" defaultValue="staff">
            <option value="staff">Staff: see orders, pack, ship and deliver</option>
            <option value="owner">Owner: everything</option>
          </select>
        </Field>
      </div>
    </StayForm>
  );
}

export function AccountForms({ account: { id, email, access, isActive } }: { account: Pick<StaffAccount, "id" | "email" | "access" | "isActive"> }) {
  const change = (what: StaffChange, icon: IconName, label: string, confirm: Confirm) => <RowButton key={what} icon={icon} label={label} of={email} action={changeAccount} fields={{ id, change: what }} confirm={confirm} />;
  return (
    <div className="pa-rowactions">
      {isActive &&
        (access === "staff"
          ? change("make_owner", "owner", "Make owner", { title: `Make ${email} an owner?`, message: "They will be able to do everything, including refunds, prices and settings.", mild: true })
          : change("make_staff", "staff", "Make staff", { title: `Make ${email} staff?`, message: "They will only be able to see orders and pack, ship and deliver them.", mild: true }))}
      {change("new_password", isActive ? "key" : "power", isActive ? "New password" : "Switch on", {
        title: isActive ? `Give ${email} a new password?` : `Switch ${email} back on?`,
        message: "You get a temporary password to pass on. They are signed out everywhere.",
        mild: true,
      })}
      {isActive && change("switch_off", "power", "Switch off", { title: `Switch off ${email}?`, message: "They are signed out at once and can’t sign in. You can switch them back on later." })}
    </div>
  );
}
