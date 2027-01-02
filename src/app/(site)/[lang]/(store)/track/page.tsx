import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";
import { SHOP_ENABLED } from "@/lib/shop";
import { TrackView } from "./track-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.shop.track.title, robots: { index: false } };
}

export default function TrackPage() {
  if (!SHOP_ENABLED) notFound();
  return (
    <div className="wrap" data-clarity-mask="true">
      <TrackView />
    </div>
  );
}
