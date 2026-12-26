// Switch for the store (docs/ecommerce-development-plan.md). While it is off
// the site is exactly the pre-launch site. next.config.ts reads this, so a
// change needs a rebuild, or a restart of `npm run dev`.

type Env = Record<string, string | undefined>;

export const shopEnabled = (env: Env): boolean => env.SHOP_ENABLED === "true";

/** Sends /api/v1/* to the store API (server/), so the browser only ever talks to this site. */
export function apiRewrites(env: Env): { source: string; destination: string }[] {
  if (!shopEnabled(env)) return [];
  const api = (env.API_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");
  return [{ source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` }];
}
