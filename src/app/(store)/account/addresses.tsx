"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Address } from "@/lib/shop-client";
import { STATES } from "../../../../server/src/shared/states";
import { Field, ShopForm } from "./form";

const states = Object.entries(STATES).sort((a, b) => a[1].localeCompare(b[1]));

export function Addresses() {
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
        Addresses
      </h2>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
      {list?.length === 0 && !editing && <p>Save an address to fill it in faster at checkout.</p>}
      <ul className="addresses">
        {list?.map((a) => (
          <li key={a.id}>
            {editing === a.id ? (
              <AddressForm address={a} cancel={() => setEditing(null)} save={(body) => change("PUT", `/addresses/${a.id}`, body)} />
            ) : (
              <>
                <address>
                  <strong>{a.fullName}</strong>
                  {a.isDefault && <span className="tag">Default</span>}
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
                    Edit<span className="sr"> address for {a.fullName}</span>
                  </button>
                  {!a.isDefault && (
                    <button className="text-btn" type="button" onClick={() => quietly(change("PUT", `/addresses/${a.id}`, { ...fields(a), isDefault: true }))}>
                      Make default
                    </button>
                  )}
                  <button className="text-btn" type="button" onClick={() => window.confirm(`Delete the address for ${a.fullName} in ${a.city}?`) && quietly(change("DELETE", `/addresses/${a.id}`))}>
                    Delete<span className="sr"> address for {a.fullName}</span>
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
            Add an address
          </button>
        )
      )}
    </section>
  );
}

/** Also used at checkout, where the PIN code decides whether we deliver. */
export function AddressFields({ address: a, problems, onPincode }: { address?: Address; problems: Record<string, string>; onPincode?: (pincode: string) => void }) {
  return (
    <>
      <Field name="fullName" label="Full name" required maxLength={80} autoComplete="name" defaultValue={a?.fullName} problem={problems.fullName} />
      <Field name="phone" label="Mobile number" type="tel" required maxLength={20} autoComplete="tel" defaultValue={a?.phone} hint="For the courier." problem={problems.phone} />
      <Field name="line1" label="House and street" required maxLength={120} autoComplete="address-line1" defaultValue={a?.line1} problem={problems.line1} />
      <Field name="line2" label="Area or landmark" maxLength={120} autoComplete="address-line2" defaultValue={a?.line2} problem={problems.line2} />
      <Field name="city" label="City or town" required maxLength={60} autoComplete="address-level2" defaultValue={a?.city} problem={problems.city} />
      <Field name="stateCode" label="State" required options={states} defaultValue={a?.stateCode} problem={problems.stateCode} />
      <Field name="pincode" label="PIN code" required maxLength={12} inputMode="numeric" autoComplete="postal-code" defaultValue={a?.pincode} problem={problems.pincode} onChange={onPincode && ((e) => onPincode(e.currentTarget.value.replace(/\s/g, "")))} />
    </>
  );
}

function AddressForm({ address, save, cancel }: { address?: Address; save: (body: object) => Promise<void>; cancel: () => void }) {
  return (
    <>
      <ShopForm label="Save address" busy="Saving…" send={save}>
        {(problems) => <AddressFields address={address} problems={problems} />}
      </ShopForm>
      <button className="text-btn" type="button" onClick={cancel}>
        Cancel
      </button>
    </>
  );
}
