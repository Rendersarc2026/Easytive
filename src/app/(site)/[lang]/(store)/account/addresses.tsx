"use client";

import { useEffect, useRef, useState } from "react";
import { useShopText } from "@/components/shop/ShopText";
import { fill } from "@/i18n/fill";
import { api, type Address } from "@/lib/shop-client";
import { STATES } from "../../../../../../server/src/shared/states";
import { Field, ShopForm } from "./form";

const states = Object.entries(STATES).sort((a, b) => a[1].localeCompare(b[1]));

export function Addresses() {
  const { t } = useShopText();
  const text = t.addresses;
  const [list, setList] = useState<Address[] | null>(null);
  const [problem, setProblem] = useState("");
  /** The address being edited, "new", or none. */
  const [editing, setEditing] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let here = true;
    api<{ addresses: Address[] }>("GET", "/addresses").then(
      (res) => here && setList(res.addresses),
      (err: Error) => here && setProblem(err.message),
    );
    return () => {
      here = false;
    };
  }, []);

  const change = async (method: "POST" | "PUT" | "DELETE", path: string, body?: object) => {
    setProblem("");
    const res = await api<{ addresses: Address[] }>(method, path, body);
    setList(res.addresses);
    setEditing(null);
    title.current?.focus();
  };
  const fields = ({ id, isDefault, ...rest }: Address) => {
    void id;
    void isDefault;
    return rest;
  };
  const quietly = (work: Promise<void>) => void work.catch((err: Error) => setProblem(err.message));

  return (
    <section aria-labelledby="addresses">
      <h2 id="addresses" ref={title} tabIndex={-1}>
        {text.title}
      </h2>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
      {list?.length === 0 && !editing && <p>{text.empty}</p>}
      <ul className="addresses">
        {list?.map((a) => (
          <li key={a.id}>
            {editing === a.id ? (
              <AddressForm address={a} cancel={() => setEditing(null)} save={(body) => change("PUT", `/addresses/${a.id}`, body)} />
            ) : (
              <>
                <address dir="ltr">
                  <strong>{a.fullName}</strong>
                  {a.isDefault && <span className="tag">{text.default}</span>}
                  <br />
                  {a.line1}
                  {a.line2 && `, ${a.line2}`}
                  <br />
                  {a.city}, {STATES[a.stateCode]} {a.pincode}
                  <br />
                  +91 {a.phone}
                </address>
                <div className="bag-actions">
                  <button className="text-btn" type="button" onClick={() => setEditing(a.id)}>
                    {text.edit}<span className="sr"> {fill(text.ofPerson, { name: a.fullName })}</span>
                  </button>
                  {!a.isDefault && (
                    <button className="text-btn" type="button" onClick={() => quietly(change("PUT", `/addresses/${a.id}`, { ...fields(a), isDefault: true }))}>
                      {text.makeDefault}
                    </button>
                  )}
                  <button className="text-btn" type="button" onClick={() => window.confirm(fill(text.confirmDelete, { name: a.fullName, city: a.city })) && quietly(change("DELETE", `/addresses/${a.id}`))}>
                    {text.delete}<span className="sr"> {fill(text.ofPerson, { name: a.fullName })}</span>
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {editing === "new" ? (
        <AddressForm cancel={() => setEditing(null)} save={(body) => change("POST", "/addresses", body)} />
      ) : (
        list &&
        !editing && (
          <button className="btn" type="button" onClick={() => setEditing("new")}>
            {text.add}
          </button>
        )
      )}
    </section>
  );
}

/** Also used at checkout, where the PIN code decides whether we deliver. */
export function AddressFields({ address: a, problems, onPincode }: { address?: Address; problems: Record<string, string>; onPincode?: (pincode: string) => void }) {
  const text = useShopText().t.addresses;
  return (
    <>
      {text.letters && <p className="pdp-small">{text.letters}</p>}
      <Field name="fullName" label={text.fullName} required maxLength={80} autoComplete="name" defaultValue={a?.fullName} problem={problems.fullName} />
      <Field name="phone" label={text.phone} type="tel" required maxLength={20} autoComplete="tel" defaultValue={a?.phone} hint={text.phoneHint} problem={problems.phone} />
      <Field name="line1" label={text.line1} required maxLength={120} autoComplete="address-line1" defaultValue={a?.line1} problem={problems.line1} />
      <Field name="line2" label={text.line2} maxLength={120} autoComplete="address-line2" defaultValue={a?.line2} problem={problems.line2} />
      <Field name="city" label={text.city} required maxLength={60} autoComplete="address-level2" defaultValue={a?.city} problem={problems.city} />
      <Field name="stateCode" label={text.state} required options={states} defaultValue={a?.stateCode} problem={problems.stateCode} />
      <Field name="pincode" label={text.pincode} required maxLength={12} inputMode="numeric" autoComplete="postal-code" defaultValue={a?.pincode} problem={problems.pincode} onChange={onPincode && ((e) => onPincode(e.currentTarget.value.replace(/\s/g, "")))} />
    </>
  );
}

function AddressForm({ address, save, cancel }: { address?: Address; save: (body: object) => Promise<void>; cancel: () => void }) {
  const { t } = useShopText();
  return (
    <>
      <ShopForm label={t.addresses.save} busy={t.saving} send={save}>
        {(problems) => <AddressFields address={address} problems={problems} />}
      </ShopForm>
      <button className="text-btn" type="button" onClick={cancel}>
        {t.cancel}
      </button>
    </>
  );
}
