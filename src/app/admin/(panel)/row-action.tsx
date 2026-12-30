"use client";

import { StayForm, type Action, type Confirm } from "./stay-form";

/** A button in a table row that switches something on or off. */
export function RowSwitch({ action, id, on, label, confirm }: { action: Action; id: string; /** The state it changes to. */ on: boolean; label: string; confirm?: Confirm }) {
  return (
    // A new key for a new state, so an old problem isn't carried over.
    <div className="pa-switch" key={String(on)}>
      <StayForm action={action} label={label} busy="Saving…" confirm={confirm}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="to" value={on ? "on" : "off"} />
      </StayForm>
    </div>
  );
}
