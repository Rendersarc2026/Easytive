"use server";

// Product and stock changes. Each action checks the session, sends the change
// to the store API (which checks it again), and expires the "catalogue" tag so
// the shop shows it straight away.

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { addProductImage, changeStock, createProduct, deleteProduct, deleteProductImage, StoreApiError, updateProduct } from "@/data/shop-admin";
import { requireUser } from "@/lib/auth";
import { uploadImage, UploadError } from "@/lib/media";
import { readProductForm, readStockForm } from "@/lib/product-form";
import { hit, limitKey } from "@/lib/rate-limit";
import { fieldProblems, problems } from "./problems";

export type FormState = { problem?: string; saved?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const uuid = (fd: FormData, key: string) => {
  const value = String(fd.get(key) ?? "");
  return UUID.test(value) ? value : null;
};

/** The message for a refused change. Anything unexpected is thrown on. */
function explain(err: unknown): FormState {
  if (!(err instanceof StoreApiError)) throw err;
  const field = err.paths.map((path) => fieldProblems[path.replace(/^body\./, "").replace(/\.\d+(?=\.|$)/g, "")]).find(Boolean);
  return { problem: field ?? problems[err.code] ?? problems.unknown };
}

export async function saveProduct(_state: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const read = readProductForm(fd);
  if ("problem" in read) return read;
  const id = uuid(fd, "id");
  let created: string | undefined;
  try {
    if (id) await updateProduct(id, read.body);
    else created = (await createProduct(read.body)).id;
  } catch (err) {
    return explain(err);
  }
  updateTag("catalogue");
  if (created) redirect(`/admin/products/${created}`);
  return { saved: "Saved. The shop shows it now." };
}

export async function removeProduct(fd: FormData) {
  await requireUser();
  const id = uuid(fd, "id");
  if (id) await deleteProduct(id);
  updateTag("catalogue");
  redirect("/admin/products");
}

export async function saveStock(_state: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const id = uuid(fd, "variantId");
  const change = readStockForm(fd);
  if (!id || !change) return { problem: "Type how many, as a whole number above zero." };
  let stock: number;
  try {
    ({ stock } = await changeStock(id, change));
  } catch (err) {
    return explain(err);
  }
  updateTag("catalogue");
  return { saved: `Saved. ${stock} in stock.` };
}

export async function addPhoto(_state: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = uuid(fd, "id");
  const file = fd.get("upload");
  if (!id || !(file instanceof File) || file.size === 0) return { problem: "Choose a photo first." };
  if (!(await hit(limitKey("upload", user.id), 60, 60 * 60)).ok) return { problem: "Too many uploads in the last hour. Wait a while and try again." };
  try {
    await addProductImage(id, { mediaKey: await uploadImage(file), alt: String(fd.get("alt") ?? "").trim().slice(0, 200) });
  } catch (err) {
    if (err instanceof UploadError) return { problem: problems[`upload-${err.code}`] };
    return explain(err);
  }
  updateTag("catalogue");
  return { saved: "Photo added." };
}

export async function removePhoto(fd: FormData) {
  await requireUser();
  const id = uuid(fd, "imageId");
  if (id) await deleteProductImage(id);
  updateTag("catalogue");
}
