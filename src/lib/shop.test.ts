import assert from "node:assert/strict";
import { test } from "node:test";
import { shopEnabled, shopRewrites } from "./shop.ts";

test("the shop is off unless SHOP_ENABLED is exactly true", () => {
  for (const value of [undefined, "", "false", "0", "1", "TRUE", "yes"]) {
    assert.equal(shopEnabled({ SHOP_ENABLED: value }), false, String(value));
  }
  assert.equal(shopEnabled({ SHOP_ENABLED: "true" }), true);
});

test("with the shop off nothing is forwarded, and shop addresses go to the usual 404 page", () => {
  for (const env of [{}, { API_URL: "http://127.0.0.1:4000" }]) {
    assert.deepEqual(shopRewrites(env), { beforeFiles: ["/shop/:path*", "/bag", "/saved", "/account/:path*", "/checkout", "/order", "/track"].flatMap((source) => [{ source, destination: "/en/shop-is-off" }, { source: `/ar${source}`, destination: "/ar/shop-is-off" }]), afterFiles: [], fallback: [] });
  }
});

test("with the shop on, only /api/v1 is forwarded to the store API", () => {
  const forwarded = (env: Record<string, string>) => shopRewrites({ SHOP_ENABLED: "true", ...env });
  assert.deepEqual(forwarded({}), {
    beforeFiles: [],
    afterFiles: [{ source: "/api/v1/:path*", destination: "http://127.0.0.1:4000/api/v1/:path*" }],
    fallback: [],
  });
  assert.deepEqual(forwarded({ API_URL: "http://127.0.0.1:4100/" }).afterFiles, [
    { source: "/api/v1/:path*", destination: "http://127.0.0.1:4100/api/v1/:path*" },
  ]);
});
