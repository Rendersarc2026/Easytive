import assert from "node:assert/strict";
import { test } from "node:test";
import { apiRewrites, shopEnabled } from "./shop.ts";

test("the shop is off unless SHOP_ENABLED is exactly true", () => {
  for (const value of [undefined, "", "false", "0", "1", "TRUE", "yes"]) {
    assert.equal(shopEnabled({ SHOP_ENABLED: value }), false, String(value));
  }
  assert.equal(shopEnabled({ SHOP_ENABLED: "true" }), true);
});

test("with the shop off nothing is forwarded, even if API_URL is set", () => {
  assert.deepEqual(apiRewrites({ API_URL: "http://127.0.0.1:4000" }), []);
});

test("with the shop on, only /api/v1 is forwarded to the store API", () => {
  assert.deepEqual(apiRewrites({ SHOP_ENABLED: "true" }), [
    { source: "/api/v1/:path*", destination: "http://127.0.0.1:4000/api/v1/:path*" },
  ]);
  assert.deepEqual(apiRewrites({ SHOP_ENABLED: "true", API_URL: "http://127.0.0.1:4100/" }), [
    { source: "/api/v1/:path*", destination: "http://127.0.0.1:4100/api/v1/:path*" },
  ]);
});
