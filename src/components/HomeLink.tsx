import type { ReactNode } from "react";
import { localePath } from "@/i18n/config";
import { currentDict } from "@/i18n/server";

/** The brand name (or `children`) linked to the home page. A plain <a> by request, so it loads the page in full. */
export async function HomeLink({ children }: { children?: ReactNode }) {
  const { lang, t } = await currentDict();
  return (
    <a className="home-link" href={localePath(lang, "/")}>
      {children ?? t.brand}
    </a>
  );
}

/**
 * Plain text with every "Easytive", "easytive.com" or "إيزيتيف" linked to the home page. For
 * copy from the admin or the dictionaries. Never use it inside another link, and
 * email addresses and longer names ("EasytiveOfficial") are left alone.
 */
export function linkBrand(text: string): ReactNode {
  const parts = text.split(/((?<![\w@./-])easytive(?:\.com)?(?![\w@-])|(?<!\p{L})إيزيتيف(?!\p{L}))/iu);
  return parts.length === 1 ? text : parts.map((part, i) => (i % 2 ? <HomeLink key={i}>{part}</HomeLink> : part));
}
