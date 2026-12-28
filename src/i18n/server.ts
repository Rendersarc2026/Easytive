import { notFound } from "next/navigation";
import { lang as langParam } from "next/root-params";
import { getDict } from ".";
import { isLang, type Lang } from "./config";

/**
 * Language of the page being rendered (the [lang] folder). For server components
 * and generateMetadata of the public site; server actions can't call it, so they
 * are given the language as an argument.
 */
export async function currentLang(): Promise<Lang> {
  const lang = await langParam();
  if (!isLang(lang)) notFound();
  return lang;
}

/** The current page's language and its text. */
export async function currentDict() {
  const lang = await currentLang();
  return { lang, t: getDict(lang) };
}
