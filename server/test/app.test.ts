import { Writable } from "node:stream";
import request from "supertest";
import { afterAll, describe, expect, test } from "vitest";
import { createApp as create, storeServices } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { createDb } from "../src/db.js";
import { createLogger } from "../src/logger.js";

const env = parseEnv(process.env);
const createApp = (deps: Parameters<typeof storeServices>[0]) => create(deps.env, storeServices(deps));
const db = createDb(env.DATABASE_URL);
// Nothing listens on port 1, so every query fails to connect.
const deadDb = createDb("postgresql://u:s3cret@127.0.0.1:1/easytive_test");
const logger = createLogger("silent");
const app = createApp({ env, db, logger });

afterAll(() => Promise.all([db.$disconnect(), deadDb.$disconnect()]));

describe("GET /api/v1/health", () => {
  test("is 200 while the database answers", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  test("is 503, without details, when it does not", async () => {
    const res = await request(createApp({ env, db: deadDb, logger })).get("/api/v1/health");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("database_unavailable");
    expect(res.text).not.toMatch(/127\.0\.0\.1|s3cret|ECONN/);
  });
});

describe("every response", () => {
  test("carries security headers, is not cached and does not name the framework", async () => {
    const { headers } = await request(app).get("/api/v1/health");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toBeDefined();
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  // Browsers keep the latest value they saw, so a shorter one here would weaken the site's.
  test("sends the same HTTPS-only rule as the site (next.config.ts)", async () => {
    const { headers } = await request(app).get("/api/v1/health");
    expect(headers["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains");
  });

  test("has a request ID that error bodies repeat", async () => {
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers["x-request-id"]).toBe(res.body.error.requestId);
  });
});

test("the configured rate limit is applied", async () => {
  const strict = createApp({ env: { ...env, RATE_LIMIT_PER_MINUTE: 1 }, db, logger });
  await request(strict).get("/api/v1/health");
  expect((await request(strict).get("/api/v1/health")).status).toBe(429);
});

test("logs the request but no cookies, credentials or query string", async () => {
  let output = "";
  const sink = new Writable({
    write(chunk, _enc, done) {
      output += chunk;
      done();
    },
  });
  await request(createApp({ env, db, logger: createLogger("info", sink) }))
    .get("/api/v1/health?token=s3cret-query")
    .set("Cookie", "easytive_admin=s3cret-cookie")
    .set("Authorization", "Bearer s3cret-bearer");
  expect(output).toContain("/api/v1/health");
  expect(output).not.toContain("s3cret");
});
