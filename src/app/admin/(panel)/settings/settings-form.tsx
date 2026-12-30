"use client";

import { toRupees } from "@/lib/product-form";
import type { Settings } from "@/lib/settings-form";
import { STATES } from "../../../../../server/src/shared/states";
import { Field, StayForm, TextField } from "../stay-form";
import { saveShopSettings } from "./actions";

const states = Object.entries(STATES).sort(([, a], [, b]) => a.localeCompare(b));

export function SettingsForm({ settings: { delivery, cod, returns, seller } }: { settings: Settings }) {
  const incomplete = !seller.legalName || !seller.address || !seller.gstin;
  return (
    <StayForm action={saveShopSettings} label="Save settings" busy="Saving…">
      <div className="a-cards">
        <div className="a-card">
          <h2>Delivery</h2>
          <div className="a-grid2 even">
            <TextField name="freeFrom" label="Free delivery from (Rs.)" value={toRupees(delivery.freeFromPaise)} required max={12} numeric hint="Orders of this much or more. 0 makes all delivery free." />
            <TextField name="charge" label="Delivery charge (Rs.)" value={toRupees(delivery.chargePaise)} required max={12} numeric hint="For smaller orders." />
          </div>
          <TextField name="blockedPincodes" label="PIN codes you don’t deliver to" value={delivery.blockedPincodes.join("\n")} rows={4} max={16000} hint="One on each line. Leave empty to deliver everywhere in India." />
        </div>
        <div className="a-card">
          <h2>Cash on delivery</h2>
          <label className="a-check">
            <input type="checkbox" name="codEnabled" defaultChecked={cod.enabled} /> Offer cash on delivery
          </label>
          <div className="a-grid2 even">
            <TextField name="codFee" label="Extra fee (Rs.)" value={toRupees(cod.feePaise)} required max={12} numeric />
            <TextField name="codMax" label="Largest order (Rs.)" value={toRupees(cod.maxOrderPaise)} required max={12} numeric hint="Bigger orders must be paid online." />
          </div>
        </div>
        <div className="a-card">
          <h2>Returns</h2>
          <p className="a-cardhint">Customers see these when they ask to return a delivered order. 0 days turns returns off.</p>
          <TextField name="returnDays" label="Days to ask for a return" value={returns.days} required max={2} numeric />
          <label className="a-check">
            <input type="checkbox" name="openedAccepted" defaultChecked={returns.openedAccepted} /> Accept opened packs
          </label>
          <label className="a-check">
            <input type="checkbox" name="customerPaysReturn" defaultChecked={returns.customerPaysReturn} /> The customer pays for sending it back
          </label>
        </div>
        <div className="a-card">
          <h2>Company details for invoices</h2>
          {incomplete && <p className="pa-alert">Invoices are marked as samples until the company name, address and GSTIN are filled in, and every product has its HSN code and GST rate.</p>}
          <div className="a-grid2 even">
            <TextField name="legalName" label="Registered company name" value={seller.legalName} max={120} />
            <TextField name="gstin" label="GSTIN" value={seller.gstin} max={20} />
          </div>
          <TextField name="address" label="Registered address" value={seller.address} rows={3} max={300} />
          <div className="a-grid2 even">
            <Field id="p-stateCode" label="State" required>
              <select className="a-input" id="p-stateCode" name="stateCode" defaultValue={seller.stateCode} required>
                {states.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <TextField name="invoicePrefix" label="Invoice numbers start with" value={seller.invoicePrefix} required max={4} />
            <TextField name="email" label="Email on invoices" value={seller.email} max={254} />
            <TextField name="phone" label="Phone on invoices" value={seller.phone} max={20} />
          </div>
        </div>
      </div>
    </StayForm>
  );
}
