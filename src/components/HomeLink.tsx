import type { ReactNode } from "react";
import { localePath } from "@/i18n/config";
import { currentLang } from "@/i18n/server";

/** "Easytive" linked to the home page. A plain <a> by request, so it loads the page in full. */
export async function HomeLink({ children = "Easytive" }: { children?: ReactNode }) {
  const home = localePath(await currentLang(), "/");
  return (
    <a className="home-link" href={home}>
      {children}
    </a>
  );
}

/**
 * Plain text with every "Easytive" / "easytive.com" linked to the home page. For
 * copy from the admin or the dictionaries. Never use it inside another link, and
 * email addresses and longer names ("EasytiveOfficial") are left alone.
 */
export function linkBrand(text: string): ReactNode {
  const parts = text.split(/((?<![\w@./-])easytive(?:\.com)?(?![\w@-]))/i);
  return parts.length === 1 ? text : parts.map((part, i) => (i % 2 ? <HomeLink key={i}>{part}</HomeLink> : part));
}
