import { createApp } from "./app.js";
import { loadEnvFile, parseEnv } from "./config/env.js";
import { createDb } from "./db.js";
import { createLogger } from "./logger.js";

loadEnvFile();
const env = parseEnv(process.env);
const logger = createLogger(env.LOG_LEVEL);
const db = createDb(env.DATABASE_URL);

const server = createApp({ env, db, logger }).listen(env.PORT, env.HOST, (err) => {
  if (err) {
    logger.fatal({ err }, "could not start");
    process.exit(1);
  }
  logger.info(`Store API on http://${env.HOST}:${env.PORT}/api/v1`);
});

// Finish the requests in progress, then stop.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => void db.$disconnect().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
