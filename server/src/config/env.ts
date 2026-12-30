import path from "node:path";
import { z } from "zod";
import { assertLocalDatabase } from "./local-database.js";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Loopback only: visitors come in through the Next.js rewrite, never directly.
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(300),
  /** The site's own address: for links in emails, and to know our own pages from other websites. */
  SITE_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:3000").transform((url) => url.replace(/\/+$/, "")),
  DATABASE_URL: z.string().min(1),
  // Test keys only until launch (Phase 7). Without them, paying online is not offered.
  RAZORPAY_KEY_ID: z.string().regex(/^rzp_test_\w+$/, "Only Razorpay test keys (rzp_test_…) may be used.").optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  /** Chosen by us and typed into Razorpay's webhook settings. Without it, webhooks are refused. */
  RAZORPAY_WEBHOOK_SECRET: z.string().min(16).optional(),
})
  .refine((e) => !e.RAZORPAY_KEY_ID === !e.RAZORPAY_KEY_SECRET, { path: ["RAZORPAY_KEY_SECRET"], message: "Set both Razorpay keys, or neither." });

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment (see server/.env.example):\n${problems.join("\n")}`);
  }
  assertLocalDatabase(result.data.DATABASE_URL);
  return result.data;
}

/** Reads server/.env if present. Variables already in the environment win. */
export function loadEnvFile(): void {
  try {
    process.loadEnvFile(path.join(import.meta.dirname, "../../.env"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}
