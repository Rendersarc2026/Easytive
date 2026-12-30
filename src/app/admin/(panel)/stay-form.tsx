"use client";

import { startTransition, useActionState, useId, useRef, type ReactNode, type SubmitEvent } from "react";
import { ConfirmButton, Spinner } from "@/app/admin/buttons";
import { Icon, type IconName } from "./icons";

// Form pieces shared by the shop's admin screens.

export type FormState = { problem?: string; saved?: string };
export type Confirm = { title: string; message: string; keepLabel?: string; /** Not for anything lost or sent for good. */ mild?: boolean };
export type Action = (state: FormState, fd: FormData) => Promise<FormState>;

/**
 * A form that stays as typed when a save is refused. (React clears a form after
 * its `action` runs, which would lose a long product description to one typo.)
 * With `confirm`, the button asks first. With `icon` too, it is an icon button for the row called `of`.
 */
export function StayForm({ action, label, busy, clear = false, confirm, icon, children }: { action: Action; label: string; busy: string; clear?: boolean; confirm?: Confirm; icon?: { name: IconName; of: string }; children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const [state, run, pending] = useActionState<FormState, FormData>(async (previous, fd) => {
    const next = await action(previous, fd);
    if (clear && next?.saved) form.current?.reset();
    return next;
  }, {});
  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => run(fd));
  };
  return (
    <form ref={form} className="a-form" onSubmit={onSubmit}>
      {children}
      <div className="a-actions">
        {confirm && icon ? (
          <ConfirmButton className={`bp-icon pa-icon${confirm.mild ? "" : " danger"}`} tip={label} name={`${label}: ${icon.of}`} title={confirm.title} message={confirm.message} keepLabel={confirm.keepLabel} confirmLabel={label} danger={!confirm.mild}>
            {pending ? <Spinner /> : <Icon name={icon.name} />}
          </ConfirmButton>
        ) : confirm && !pending ? (
          <ConfirmButton className={`a-btn small${confirm.mild ? "" : " danger"}`} title={confirm.title} message={confirm.message} keepLabel={confirm.keepLabel} confirmLabel={label} danger={!confirm.mild}>
            {label}
          </ConfirmButton>
        ) : (
          <button className="a-btn small" type="submit" disabled={pending}>
            {pending ? (
              <span className="a-pending">
                <Spinner />
                {busy}
              </span>
            ) : (
              label
            )}
          </button>
        )}
        <span role="status" className="pa-saved">
          {!pending && state?.saved}
        </span>
      </div>
      {!pending && state?.problem && (
        <p className="a-error" role="alert">
          {state.problem}
        </p>
      )}
    </form>
  );
}

export function Field({ id, label, hint, required, children }: { id: string; label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="a-field">
      <label className="a-label" htmlFor={id}>
        {label}
        {required && (
          <span className="a-req" aria-hidden>
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <span className="a-cardhint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
    </div>
  );
}

type Text = { name: string; label: string; value?: string | number | null; hint?: string; required?: boolean; max?: number; rows?: number; numeric?: boolean; list?: string };
export function TextField({ name, label, value, hint, required, max, rows, numeric, list }: Text) {
  // Unique on the page: Next.js keeps the last page hidden, with its own fields of the same name.
  const id = useId();
  const shared = { id, name, defaultValue: value ?? "", required, maxLength: max, "aria-describedby": hint ? `${id}-hint` : undefined };
  return (
    <Field id={id} label={label} hint={hint} required={required}>
      {rows ? <textarea className="a-input" rows={rows} {...shared} /> : <input className="a-input" inputMode={numeric ? "numeric" : undefined} list={list} {...shared} />}
    </Field>
  );
}
