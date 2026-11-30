import type { ReactNode } from "react";

/** "Easytive" linked to the home page. A plain <a> by request, so it loads the page in full. */
export function HomeLink({ children = "Easytive" }: { children?: ReactNode }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a className="home-link" href="/">
      {children}
    </a>
  );
}

/**
 * Plain text with every "Easytive" / "easytive.com" linked to the home page. For
 * copy from the admin or data/site.ts. Never use it inside another link, and
 * email addresses and longer names ("EasytiveOfficial") are left alone.
 */
export function linkBrand(text: string): ReactNode {
  const parts = text.split(/((?<![\w@./-])easytive(?:\.com)?(?![\w@-]))/i);
  return parts.length === 1 ? text : parts.map((part, i) => (i % 2 ? <HomeLink key={i}>{part}</HomeLink> : part));
}
