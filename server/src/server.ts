import { createApp, storeServices } from "./app.js";
import { loadEnvFile, parseEnv } from "./config/env.js";
import { createDb } from "./db.js";
import { createLogger } from "./logger.js";
import { startSweeping } from "./modules/orders/sweep.js";

loadEnvFile();
const env = parseEnv(process.env);
const logger = createLogger(env.LOG_LEVEL);
const db = createDb(env.DATABASE_URL);

const services = storeServices({ env, db, logger });

const server = createApp(env, services).listen(env.PORT, env.HOST, (err) => {
  if (err) {
    logger.fatal({ err }, "could not start");
    process.exit(1);
  }
  logger.info(`Store API on http://${env.HOST}:${env.PORT}/api/v1`);
  if (!services.provider) logger.warn("No Razorpay keys: paying online is off");
});
const stopSweeping = startSweeping(services);

// Finish the requests in progress, then stop.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    const swept = stopSweeping();
    server.close(() => void swept.then(() => db.$disconnect()).finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
