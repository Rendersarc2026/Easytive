import express, { type Router } from "express";
import request from "supertest";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { ApiError, errorHandler, notFound } from "../src/middleware/errors.js";
import { rateLimiter } from "../src/middleware/rate-limit.js";
import { endpoint } from "../src/middleware/validate.js";

function appWith(add: (r: Router) => void) {
  const app = express();
  app.set("trust proxy", "loopback");
  app.use(express.json({ limit: "1kb" }));
  add(app);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe("endpoint", () => {
  const app = appWith((r) => {
    r.post(
      "/items/:id",
      endpoint(
        { params: z.object({ id: z.coerce.number().int() }), query: z.object({ gift: z.stringbool().optional() }), body: z.object({ qty: z.number().int() }) },
        (input, _req, res) => {
          res.json(input);
        },
      ),
    );
    r.get("/plain", endpoint({}, (_input, _req, res) => void res.json({ ok: true })));
  });

  test("hands parsed values to the handler", async () => {
    const res = await request(app).post("/items/7?gift=true").send({ qty: 2 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ params: { id: 7 }, query: { gift: true }, body: { qty: 2 } });
  });

  test("lists every bad field, wherever it was sent", async () => {
    const res = await request(app).post("/items/abc").send({ qty: "2" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_failed");
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(["params.id", "body.qty"]);
  });

  test("rejects an unknown body field", async () => {
    const res = await request(app).post("/items/7").send({ qty: 2, price: 1 });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.error.details)).toContain("price");
  });

  test("rejects text with a null character, which the database can't store", async () => {
    const items = appWith((r) => void r.post("/n", endpoint({ query: z.object({ q: z.string().optional() }), body: z.object({ a: z.looseObject({}).optional() }) }, (_input, _req, res) => void res.json({ ok: true }))));
    expect((await request(items).post("/n?q=a%00b").send({})).body.error?.details).toEqual([{ path: "query.q", message: "Contains a character that can’t be used." }]);
    expect((await request(items).post("/n").send({ a: { b: ["fine", "\u0000"] } })).body.error?.details[0].path).toBe("body.a.b.1");
    expect((await request(items).post("/n").send({ a: { b: "\\u0000" } })).status).toBe(200); // typed out, it is ordinary text
  });

  test("answers a hostile body with a short error", async () => {
    const app = express();
    app.use(express.json({ limit: "100kb" }));
    app.post("/n", endpoint({ body: z.object({ a: z.array(z.string()).optional() }) }, (_input, _req, res) => void res.json({ ok: true })));
    app.use(errorHandler);
    const nulls = Array<string>(5_000).fill("\0");
    for (const body of [{ ["k".repeat(20_000)]: nulls }, { a: nulls }, { a: Array<number>(20_000).fill(1) }]) {
      const res = await request(app).post("/n").send(body);
      expect(res.status).toBe(400);
      expect(res.text.length).toBeLessThan(25_000);
    }
    const deep = await request(app).post("/n").type("json").send(`{"x":${"[".repeat(45_000)}${"]".repeat(45_000)}}`);
    expect(deep.status).toBe(400);
  });

  test("rejects input on a route that declares none", async () => {
    expect((await request(app).get("/plain?debug=1")).status).toBe(400);
    expect((await request(app).get("/plain")).status).toBe(200);
  });
});

describe("errors", () => {
  const app = appWith((r) => {
    r.get("/crash", async () => {
      throw new Error("password is hunter2");
    });
    r.get("/taken", () => {
      throw new ApiError(409, "out_of_stock", "That item has sold out.");
    });
    r.post("/echo", (req, res) => void res.json(req.body));
  });

  test("hides the message of an unexpected error", async () => {
    const res = await request(app).get("/crash");
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("internal_error");
    expect(res.text).not.toContain("hunter2");
  });

  test("passes on a deliberate ApiError", async () => {
    const res = await request(app).get("/taken");
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "out_of_stock", message: "That item has sold out." });
  });

  test("unknown path is a JSON 404", async () => {
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  test("malformed JSON is a 400", async () => {
    const res = await request(app).post("/echo").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_json");
  });

  test("oversized body is a 413", async () => {
    const res = await request(app).post("/echo").send({ a: "x".repeat(2000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("body_too_large");
  });

  test("badly encoded path is a 400, not a 500", async () => {
    const encoded = appWith((r) => r.get("/p/:id", (_req, res) => void res.end()));
    expect((await request(encoded).get("/p/%E0%A4%A")).status).toBe(400);
  });
});

describe("rateLimiter", () => {
  const limited = () =>
    appWith((r) => {
      r.use(rateLimiter(2));
      r.get("/", (_req, res) => void res.json({ ok: true }));
    });
  const from = (app: express.Express, ip: string) => request(app).get("/").set("X-Forwarded-For", ip);

  test("stops a client over the limit, in the standard error format", async () => {
    const app = limited();
    await from(app, "203.0.113.1");
    await from(app, "203.0.113.1");
    const res = await from(app, "203.0.113.1");
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("rate_limited");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
  });

  test("counts each visitor behind the proxy separately", async () => {
    const app = limited();
    await from(app, "203.0.113.1");
    await from(app, "203.0.113.1");
    expect((await from(app, "203.0.113.2")).status).toBe(200);
  });

  test("a forged extra address does not reset the count", async () => {
    const app = limited();
    await from(app, "1.1.1.1, 203.0.113.1");
    await from(app, "2.2.2.2, 203.0.113.1");
    expect((await from(app, "3.3.3.3, 203.0.113.1")).status).toBe(429);
  });
});
