import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings } from "@/data/shop-admin";
import { requireOwner } from "@/lib/auth";
import { SHOP_ENABLED } from "@/lib/shop";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Shop settings" };

export default async function SettingsPage() {
  await requireOwner();
  if (!SHOP_ENABLED) notFound();
  return (
    <>
      <header className="bp-head">
        <h1>Shop settings</h1>
      </header>
      <SettingsForm settings={await getSettings()} />
    </>
  );
}
