import { describe, expect, test } from "vitest";
import { assertLocalDatabase } from "../src/config/local-database.js";
import { parseEnv } from "../src/config/env.js";

const LOCAL = "postgresql://u:s3cret@localhost:5432/easytive_dev?schema=shop";

describe("assertLocalDatabase", () => {
  test.each([
    LOCAL,
    "postgres://u:p@127.0.0.1/easytive_test",
    "postgresql://u:p@[::1]:5432/easytive_dev",
  ])("accepts %s", (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });

  test.each([
    ["a Supabase host", "postgresql://u:s3cret@aws-0-ap-south-1.pooler.supabase.com:6543/easytive_dev"],
    ["a look-alike host", "postgresql://u:s3cret@localhost.example.com/easytive_dev"],
    ["a host override in the query", "postgresql://u:s3cret@localhost/easytive_dev?host=db.example.com"],
    ["a private network address", "postgresql://u:s3cret@192.168.1.5/easytive_dev"],
    ["another database, e.g. through a tunnel", "postgresql://u:s3cret@localhost/postgres"],
    ["no host", "postgresql:///easytive_dev"],
    ["another protocol", "mysql://u:s3cret@localhost/easytive_dev"],
    ["text that is not a URL", "s3cret"],
  ])("refuses %s without leaking the password", (_name, url) => {
    let message = "";
    try {
      assertLocalDatabase(url);
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toMatch(/local/i);
    expect(message).not.toContain("s3cret");
  });
});

describe("parseEnv", () => {
  test("applies safe defaults", () => {
    expect(parseEnv({ DATABASE_URL: LOCAL })).toEqual({
      NODE_ENV: "development",
      HOST: "127.0.0.1",
      PORT: 4000,
      LOG_LEVEL: "info",
      RATE_LIMIT_PER_MINUTE: 300,
      SITE_URL: "http://localhost:3000",
      DATABASE_URL: LOCAL,
    });
  });

  test("refuses a remote database", () => {
    expect(() => parseEnv({ DATABASE_URL: "postgresql://u:p@db.example.com/easytive_dev" })).toThrow(/local/i);
  });

  test("names every missing or invalid variable", () => {
    expect(() => parseEnv({ PORT: "99999" })).toThrow(/PORT[\s\S]*DATABASE_URL|DATABASE_URL[\s\S]*PORT/);
  });
});

describe("Razorpay keys", () => {
  const base = { DATABASE_URL: "postgresql://easytive_dev:x@localhost:5432/easytive_dev" };
  test("a live key is refused, and so is half a pair", () => {
    expect(() => parseEnv({ ...base, RAZORPAY_KEY_ID: "rzp_live_abc", RAZORPAY_KEY_SECRET: "shh-very-secret" })).toThrow(/Only Razorpay test keys/);
    expect(() => parseEnv({ ...base, RAZORPAY_KEY_ID: "rzp_test_abc" })).toThrow(/both Razorpay keys/);
    expect(parseEnv({ ...base, RAZORPAY_KEY_ID: "rzp_test_abc", RAZORPAY_KEY_SECRET: "x" }).RAZORPAY_KEY_ID).toBe("rzp_test_abc");
  });
});
