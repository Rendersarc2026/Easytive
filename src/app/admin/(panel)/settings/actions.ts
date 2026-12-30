"use server";

import { saveSettings, StoreApiError } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { readSettingsForm, settingsProblems } from "@/lib/settings-form";
import type { FormState } from "../stay-form";

export async function saveShopSettings(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const read = readSettingsForm(fd);
  if ("problem" in read) return read;
  try {
    await saveSettings(read.body);
  } catch (err) {
    if (!(err instanceof StoreApiError)) throw err;
    const field = err.paths.map((path) => settingsProblems[path.replace(/^body\./, "").replace(/\.\d+$/, "")]).find(Boolean);
    return { problem: field ?? "That didn’t save. Check the form and try again." };
  }
  return { saved: "Saved. New orders use it now." };
}
