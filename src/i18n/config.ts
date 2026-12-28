// Languages of the public site. English has no prefix (/about), Arabic does
// (/ar/about), on both domains. No imports here: proxy.ts, client components and
// the tests all use this file.

export const LANGS = ["en", "ar"] as const;
export type Lang = (typeof LANGS)[number];

/** Remembers the language a visitor picked with the header button. */
export const LANG_COOKIE = "lang";

export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);

/** A public path in a language: "/about" → "/about" (English) or "/ar/about" (Arabic). */
export function localePath(lang: Lang, path: string): string {
  if (lang === "en") return path;
  return path === "/" ? "/ar" : `/ar${path}`;
}

/** The path without its language part: "/ar/about", "/en/about" and "/about" → "/about". */
export const stripLang = (pathname: string): string => pathname.replace(/^\/(?:en|ar)(?=\/|$)/, "") || "/";
