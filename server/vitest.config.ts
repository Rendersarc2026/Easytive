import { defineConfig } from "vitest/config";

const DATABASE_URL = "postgresql://easytive_dev:easytive_dev@localhost:5432/easytive_test";

/** Changes the store's settings, which every other file reads, so it runs after them. */
const LAST = "test/orders-admin.test.ts";
const shared = { env: { NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL } };

export default defineConfig({
  test: {
    // Applies pending Prisma migrations to easytive_test before the first test.
    globalSetup: "test/global-setup.ts",
    env: shared.env,
    projects: [
      { test: { ...shared, name: "api", include: ["test/**/*.test.ts"], exclude: [LAST], sequence: { groupOrder: 0 } } },
      { test: { ...shared, name: "settings", include: [LAST], sequence: { groupOrder: 1 } } },
    ],
  },
});
