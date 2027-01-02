"use client";

import { createContext, use, useEffect, type ReactNode } from "react";
import type { Dict } from "@/i18n";
import { type Lang, localePath } from "@/i18n/config";
import { setProblems } from "@/lib/shop-client";

type Value = { lang: Lang; t: Dict["shop"] };
const Context = createContext<Value | null>(null);

/** Gives the store's client components their language and text. Around every store page (layout.tsx). */
export function ShopText({ lang, t, children }: Value & { children: ReactNode }) {
  // Messages come from the API in English; shop-client.ts puts them in the page's language.
  useEffect(() => setProblems(t.problems), [t]);
  return <Context value={{ lang, t }}>{children}</Context>;
}

/** The page's language, the store's text, and `to`, which makes a link stay in that language. */
export function useShopText() {
  const value = use(Context);
  if (!value) throw new Error("useShopText() needs <ShopText> around it.");
  return { ...value, to: (path: string) => localePath(value.lang, path) };
}
