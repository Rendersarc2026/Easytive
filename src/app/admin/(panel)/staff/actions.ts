"use server";

import { refresh } from "next/cache";
import { addStaff, changeStaff, type StaffChange } from "@/data/staff";
import { requireOwner } from "@/lib/auth";
import { normalizeEmail } from "@/lib/password";
import type { FormState } from "../stay-form";

const CHANGES: StaffChange[] = ["make_owner", "make_staff", "switch_off", "new_password"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const handOver = (password: string) => `Copy this now, it is shown only once. It works for 72 hours, and they choose their own when they sign in. Temporary password: ${password}`;

export async function addAccount(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const email = normalizeEmail(String(fd.get("email") ?? ""));
  if (!email) return { problem: "Enter an email address, such as name@example.com." };
  const password = await addStaff(email, fd.get("access") === "owner" ? "owner" : "staff");
  if (!password) return { problem: "That address already has an account. Find it in the list below." };
  refresh();
  return { saved: handOver(password) };
}

export async function changeAccount(_state: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = String(fd.get("id") ?? "");
  const change = CHANGES.find((c) => c === fd.get("change"));
  const { ok, password } = change && UUID.test(id) ? await changeStaff(id, change) : { ok: false };
  if (!ok) return { problem: "That didn’t work. Reload the page and try again." };
  refresh();
  return password ? { saved: handOver(password) } : {};
}
