import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentDict } from "@/i18n/server";

// The 404 page's browser title: not-found.tsx can't set it for this route.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.notFound.title, robots: { index: false } };
}

// Any public address that isn't a page. It exists so the 404 page is shown in the
// visitor's language: a not-found.tsx alone only answers notFound() calls.
export default function MissingPage() {
  notFound();
}
