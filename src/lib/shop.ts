// Switch for the store (docs/ecommerce-development-plan.md). While it is off
// the site is exactly the pre-launch site. next.config.ts reads this, so a
// change needs a rebuild, or a restart of `npm run dev`.

type Env = Record<string, string | undefined>;

export const shopEnabled = (env: Env): boolean => env.SHOP_ENABLED === "true";

/**
 * The same switch for pages and components, browser code included. next.config.ts
 * writes the value into the build.
 */
export const SHOP_ENABLED = process.env.NEXT_PUBLIC_SHOP_ENABLED === "true";

/** Where the site's server finds the store API. */
export const apiUrl = (env: Env): string => (env.API_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");

/** Every address under src/app/(store). */
const STORE_PAGES = ["/shop/:path*", "/bag", "/saved", "/account/:path*", "/checkout", "/order", "/track"];

type Rewrite = { source: string; destination: string };

/**
 * On: /api/v1/* goes to the store API (server/), so the browser only ever talks to this site.
 * Off: the store's pages go to an address that doesn't exist, which serves the site's ready-made
 * 404 page. (notFound() inside those pages would send an empty page until JavaScript runs.)
 */
export function shopRewrites(env: Env): { beforeFiles: Rewrite[]; afterFiles: Rewrite[]; fallback: Rewrite[] } {
  return shopEnabled(env)
    ? { beforeFiles: [], afterFiles: [{ source: "/api/v1/:path*", destination: `${apiUrl(env)}/api/v1/:path*` }], fallback: [] }
    : { beforeFiles: STORE_PAGES.map((source) => ({ source, destination: "/shop-is-off" })), afterFiles: [], fallback: [] };
}
