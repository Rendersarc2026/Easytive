"use client";

import { useId, useRef, useState, type ComponentProps, type ReactNode, type SubmitEvent } from "react";
import { EyeIcon } from "@/components/shop/icons";
import { useShopText } from "@/components/shop/ShopText";
import { fill } from "@/i18n/fill";
import { ShopError } from "@/lib/shop-client";

type Send = (values: Record<string, string>) => Promise<void>;

/** A form that sends JSON, keeps what was typed, and puts the server's message beside the right field. */
export function ShopForm({ send, label, busy, disabled = false, children }: { send: Send; label: string; busy: string; disabled?: boolean; children: (problems: Record<string, string>) => ReactNode }) {
  const { t } = useShopText();
  const form = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<{ sending: boolean; problem: string; fields: Record<string, string> }>({ sending: false, problem: "", fields: {} });

  const onSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (state.sending) return;
    const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]));
    setState({ sending: true, problem: "", fields: {} });
    try {
      await send(values);
      setState({ sending: false, problem: "", fields: {} });
    } catch (err) {
      const { message, fields } = err instanceof ShopError ? err : { message: t.form.wrong, fields: {} };
      const [first] = Object.keys(fields).filter((name) => form.current?.elements.namedItem(name));
      setState({ sending: false, problem: first ? "" : message, fields });
      if (first) (form.current?.elements.namedItem(first) as HTMLElement | null)?.focus();
    }
  };

  return (
    <form ref={form} className="shop-form" onSubmit={onSubmit}>
      {children(state.fields)}
      {state.problem && (
        <p className="form-problem" role="alert">
          {state.problem}
        </p>
      )}
      <button className="btn btn-dark" type="submit" disabled={disabled || state.sending}>
        {state.sending ? busy : label}
      </button>
    </form>
  );
}

type FieldProps = Omit<ComponentProps<"input">, "id"> & { name: string; label: string; hint?: string; problem?: string; options?: [string, string][]; /** A button that sits inside the box, at its end. */ inside?: ReactNode };

export function Field({ name, label, hint, problem, options, inside, ...input }: FieldProps) {
  const { t } = useShopText();
  // Unique on the page: Next.js keeps the last page hidden, with its own fields of the same name.
  const id = useId();
  const described = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(" ") || undefined;
  const shared = { id, name, "aria-describedby": described, "aria-invalid": problem ? true : undefined };
  return (
    <div className="shop-field">
      <label htmlFor={id}>
        {label}
        {!input.required && <span> {t.form.optional}</span>}
      </label>
      {options ? (
        <select {...shared} required={input.required} autoComplete={input.autoComplete} defaultValue={input.defaultValue ?? ""}>
          <option value="" disabled>
            {t.form.choose}
          </option>
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      ) : (
        <div className="shop-input">
          <input {...input} {...shared} />
          {inside}
        </div>
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {problem && (
        <small className="form-problem" id={`${id}-problem`}>
          {problem}
        </small>
      )}
    </div>
  );
}

/** Matches server/src/lib/password.ts. */
export const PASSWORD_MIN = 10;

export function PasswordField({ label, isNew = false, problem }: { label: string; isNew?: boolean; problem?: string }) {
  const text = useShopText().t.form;
  const [shown, setShown] = useState(false);
  return (
    <Field
      name="password"
      label={label}
      type={shown ? "text" : "password"}
      required
      minLength={isNew ? PASSWORD_MIN : undefined}
      maxLength={128}
      autoComplete={isNew ? "new-password" : "current-password"}
      autoCapitalize="none"
      spellCheck={false}
      hint={isNew ? fill(text.passwordHint, { n: PASSWORD_MIN }) : undefined}
      problem={problem}
      inside={
        // The name stays "Show password"; aria-pressed says whether it is on.
        <button className="shop-eye" type="button" aria-label={text.showPassword} title={shown ? text.hidePassword : text.showPassword} aria-pressed={shown} onClick={() => setShown((s) => !s)}>
          <EyeIcon off={shown} />
        </button>
      }
    />
  );
}
