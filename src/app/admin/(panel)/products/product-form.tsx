"use client";

import { useId, useRef, useState } from "react";
import type { AdminProduct } from "@/data/shop-admin";
import { faqsToText, ingredientsToText, STOCK_REASONS, toRupees } from "@/lib/product-form";
import { PhotoField } from "../photo-field";
import { Field, StayForm, TextField, type Action } from "../stay-form";
import { addPhoto, saveProduct, saveStock } from "./actions";

function Packs({ variants }: { variants: AdminProduct["variants"] }) {
  const nextKey = useRef(0);
  const [rows, setRows] = useState<{ key: string; v?: AdminProduct["variants"][number] }[]>(() => (variants.length ? variants.map((v) => ({ key: v.id, v })) : [{ key: "first" }]));
  return (
    <fieldset className="pa-packs">
      <legend>Packs and prices</legend>
      {rows.map(({ key, v }) => {
        const input = (name: string, label: string, value: string | number | null | undefined, more: object = {}) => (
          <label>
            <span className="a-label">{label}</span>
            <input className="a-input" name={`variant.${name}`} defaultValue={value ?? ""} {...more} />
          </label>
        );
        return (
          <div className="pa-pack" key={key}>
            <input type="hidden" name="variant.id" value={v?.id ?? ""} />
            {input("name", "Pack *", v?.name, { placeholder: "60 capsules", required: true, maxLength: 80 })}
            {input("sku", "SKU *", v?.sku, { required: true, maxLength: 40, autoCapitalize: "characters", spellCheck: false })}
            {input("price", "Price (Rs.) *", v && toRupees(v.pricePaise), { required: true, inputMode: "decimal" })}
            {input("mrp", "MRP (Rs.) *", v && toRupees(v.mrpPaise), { required: true, inputMode: "decimal" })}
            {input("lowStockAt", "Warn at", v?.lowStockAt ?? 10, { inputMode: "numeric" })}
            {input("weightGrams", "Weight (g)", v?.weightGrams, { inputMode: "numeric" })}
            {rows.length > 1 && (
              <button type="button" className="a-linkbtn" onClick={() => setRows((r) => r.filter((x) => x.key !== key))}>
                Remove<span className="a-sr"> {v?.name ?? "this pack"}</span>
              </button>
            )}
          </div>
        );
      })}
      <button type="button" className="a-btn small ghost" onClick={() => setRows((r) => [...r, { key: `new-${nextKey.current++}` }])}>
        Add a pack
      </button>
    </fieldset>
  );
}

export function ProductForm({ product: p, categories }: { product?: AdminProduct; categories: string[] }) {
  const listId = useId();
  return (
    <StayForm action={saveProduct} label={p ? "Save product" : "Add product"} busy="Saving…">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="a-grid2 even">
        <TextField name="name" label="Name" value={p?.name} required max={120} />
        <TextField name="category" label="Category" value={p?.category.name} required max={60} list={listId} hint="Pick one, or type a new name to add it." />
        <datalist id={listId}>
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <TextField name="descriptor" label="Line under the name" value={p?.descriptor} max={160} />
      <Packs variants={p?.variants ?? []} />
      <TextField name="description" label="Description" value={p?.description} rows={5} max={5000} />
      <div className="a-grid2 even">
        <TextField name="ingredients" label="Ingredients" value={p && ingredientsToText(p.ingredients)} rows={6} hint="One a line, with the amount after a bar: Cranberry extract | 500 mg" />
        <TextField name="faqs" label="Questions and answers" value={p && faqsToText(p.faqs)} rows={6} hint="Question on one line, answer below it, then a blank line." />
        <TextField name="directions" label="How to take it" value={p?.directions} rows={3} max={1000} />
        <TextField name="warnings" label="Warnings" value={p?.warnings} rows={3} max={2000} />
      </div>
      <div className="pa-legal">
        <TextField name="hsnCode" label="HSN code" value={p?.hsnCode} numeric max={8} />
        <TextField name="gstPercent" label="GST %" value={p?.gstPercent} numeric max={3} hint="From your accountant." />
        <TextField name="fssaiLicence" label="FSSAI licence" value={p?.fssaiLicence} numeric max={14} />
        <TextField name="countryOfOrigin" label="Country of origin" value={p ? p.countryOfOrigin : "India"} max={60} />
        <TextField name="shelfLife" label="Shelf life" value={p?.shelfLife} max={120} />
        <TextField name="position" label="Order in shop" value={p?.position ?? 0} numeric max={4} hint="Lowest first." />
      </div>
      <TextField name="manufacturer" label="Made by (name and address)" value={p?.manufacturer} max={300} />
      <label className="a-check">
        <input type="checkbox" name="isLive" defaultChecked={p?.isLive ?? false} /> Show in the shop
      </label>
      <label className="a-check">
        <input type="checkbox" name="isSample" defaultChecked={p?.isSample ?? false} /> Sample product (shows a notice, hidden from search engines)
      </label>
    </StayForm>
  );
}

export function StockForm({ variant: v }: { variant: AdminProduct["variants"][number] }) {
  const id = (name: string) => `s-${v.id}-${name}`;
  return (
    <section className="pa-stock" aria-labelledby={id("title")}>
      <h3 id={id("title")}>
        {v.name} <StockCount stock={v.stock} lowStockAt={v.lowStockAt} />
      </h3>
      <StayForm action={saveStock} label="Update stock" busy="Saving…" clear>
        <input type="hidden" name="variantId" value={v.id} />
        <div className="a-grid3">
          <Field id={id("count")} label="How many" required>
            <input className="a-input" id={id("count")} name="count" inputMode="numeric" pattern="\d{1,6}" required autoComplete="off" />
          </Field>
          <Field id={id("reason")} label="Why">
            <select className="a-input" id={id("reason")} name="reason" defaultValue="received">
              {STOCK_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id={id("note")} label="Note">
            <input className="a-input" id={id("note")} name="note" maxLength={300} placeholder="Batch or invoice number" />
          </Field>
        </div>
      </StayForm>
    </section>
  );
}

export function StockCount({ stock, lowStockAt }: { stock: number; lowStockAt: number }) {
  const state = stock === 0 ? "out" : stock <= lowStockAt ? "low" : "ok";
  return (
    <span className={`pa-count ${state}`}>
      {stock} in stock{state !== "ok" && (state === "out" ? ", sold out" : ", low")}
    </span>
  );
}

export function PhotoForm({ productId }: { productId: string }) {
  const photoId = useId();
  // A new key after each upload gives the picker a clean start.
  const [round, setRound] = useState(0);
  const upload: Action = async (state, fd) => {
    const next = await addPhoto(state, fd);
    if (next.saved) setRound((r) => r + 1);
    return next;
  };
  return (
    <StayForm action={upload} label="Add photo" busy="Uploading…" clear>
      <input type="hidden" name="id" value={productId} />
      <PhotoField key={round} current="" id={photoId} label="New photo" required missingText="Choose a photo." />
      <TextField name="alt" label="What the photo shows" max={200} hint="Read out to people who can't see it, such as: A grey jar with a white label." />
    </StayForm>
  );
}
