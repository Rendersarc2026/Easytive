import { defineConfig } from "prisma/config";
import { loadEnvFile } from "./src/config/env.js";
import { assertLocalDatabase } from "./src/config/local-database.js";

loadEnvFile();
// `prisma generate` needs no database, so a missing URL is left for the
// commands that do need one to report.
const url = process.env.DATABASE_URL ?? "";
if (url) assertLocalDatabase(url);

/** Without this, Prisma would keep its migration table, and create ours, in `public`. */
function inShopSchema(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  parsed.searchParams.set("schema", "shop");
  return parsed.href;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: url && inShopSchema(url) },
});
