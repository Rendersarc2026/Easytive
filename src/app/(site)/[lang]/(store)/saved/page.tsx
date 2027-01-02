import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { SavedList } from "./saved-list";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.header.saved, robots: { index: false } };
}

export default async function SavedPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap">
      <div className="shop-head">
        <h1>{(await currentDict()).t.header.saved}</h1>
      </div>
      <SavedList />
    </div>
  );
}
