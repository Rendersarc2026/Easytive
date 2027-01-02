// Which language a public address is shown in. Used by proxy.ts for every page
// request; kept apart from it, without Next.js imports, so it can be tested.
import { isLang, type Lang, localePath, stripLang } from "./config.ts";

type RouteRequest = {
  pathname: string;
  /** Host header, port included. */
  host: string;
  /** Value of the LANG_COOKIE cookie. */
  cookie: string | undefined;
  method: string;
  /** Host whose default language is Arabic (from SITE_URL_AE), or null when there is none. */
  arabicHost: string | null;
};

export type Route =
  /** Send the visitor to this path, saving `save` as their language. */
  | { type: "redirect"; path: string; save?: Lang }
  /** Show the page at this address: Arabic with /ar, English without (rewrites in next.config.ts). */
  | { type: "next" };

const bareHost = (host: string) => host.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");

export function routeFor({ pathname, host, cookie, method, arabicHost }: RouteRequest): Route {
  const prefix = /^\/(en|ar)(?=\/|$)/.exec(pathname)?.[1];
  if (prefix === "ar") return { type: "next" };
  // The English button's address. Saving the choice first keeps the .ae domain
  // from sending the visitor straight back to Arabic.
  if (prefix === "en") return { type: "redirect", path: stripLang(pathname), save: "en" };

  const domainDefault: Lang = arabicHost !== null && bareHost(host) === bareHost(arabicHost) ? "ar" : "en";
  const lang = isLang(cookie) ? cookie : domainDefault;
  // Only page views move to Arabic. A form or load-more request from an open
  // English page must reach that page.
  if (lang === "ar" && (method === "GET" || method === "HEAD")) return { type: "redirect", path: localePath("ar", pathname) };
  return { type: "next" };
}
