import { loadEnvFile, parseEnv } from "../src/config/env.js";
import { createDb } from "../src/db.js";
import { seed } from "./seed-data.js";

loadEnvFile();
// parseEnv refuses any database that is not local.
const db = createDb(parseEnv(process.env).DATABASE_URL);
try {
  console.log(`${await seed(db)} sample products added.`);
} finally {
  await db.$disconnect();
}
