import { randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, expect, test } from "vitest";
import { admin, adminSession, app, db } from "./helpers.js";

afterAll(() => db.$disconnect());

test("a signed-in admin is let in", async () => {
  const { token } = await adminSession();
  expect((await admin(token).get("/products")).status).toBe(200);
});

test("no token, or a made-up one, is a 401", async () => {
  expect((await request(app).get("/api/v1/admin/products")).status).toBe(401);
  expect((await admin(randomBytes(32).toString("base64url")).get("/products")).status).toBe(401);
  expect((await admin("short").get("/products")).status).toBe(401);
});

test("a session cookie alone is not accepted, so another site cannot use it", async () => {
  const { token } = await adminSession();
  const res = await request(app).get("/api/v1/admin/products").set("Cookie", `easytive_admin=${token}; __Host-easytive_admin=${token}`);
  expect(res.status).toBe(401);
});

test.each([
  ["expired", { expired: true }],
  ["signed-out", { sessionActive: false }],
  ["idle for over 8 hours", { idleHours: 9 }],
  ["disabled account's", { userActive: false }],
])("session refused: %s", async (_name, options) => {
  const { token } = await adminSession(options);
  expect((await admin(token).get("/products")).status).toBe(401);
});

test("an account still on a temporary password is a 403", async () => {
  const { token } = await adminSession({ mustChangePassword: true });
  expect((await admin(token).get("/products")).status).toBe(403);
});

test("a blocked address is refused even with a good session", async () => {
  const { token } = await adminSession();
  await db.$executeRaw`insert into easytive.ip_blocks (ip, blocked_until, reason) values ('198.51.100.7', now() + interval '1 hour', 'test')
    on conflict (ip) do update set blocked_until = excluded.blocked_until, is_active = true`;
  expect((await admin(token).get("/products").set("X-Forwarded-For", "198.51.100.7")).status).toBe(401);
  expect((await admin(token).get("/products").set("X-Forwarded-For", "198.51.100.8")).status).toBe(200);
});

test("unknown admin paths do not reveal themselves to strangers", async () => {
  expect((await request(app).get("/api/v1/admin/nope")).status).toBe(401);
});
