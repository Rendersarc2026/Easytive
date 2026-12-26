import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SHOP_ENABLED } from "@/lib/shop";
import { PasswordView } from "./password-view";

export const metadata: Metadata = { title: "Choose a password", robots: { index: false }, referrer: "no-referrer" };

export default function PasswordPage() {
  if (!SHOP_ENABLED) notFound();
  return <PasswordView />;
}
