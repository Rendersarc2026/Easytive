import { ar } from "./ar";
import type { Lang } from "./config";
import { type Dict, en } from "./en";

export type { Dict };

const dictionaries: Record<Lang, Dict> = { en, ar };

/** The site's text in a language. Server only: pass client components just the strings they show. */
export const getDict = (lang: Lang): Dict => dictionaries[lang];
