import { defineConfig } from "vitest/config";

const DATABASE_URL = "postgresql://easytive_dev:easytive_dev@localhost:5432/easytive_test";

export default defineConfig({
  test: {
    // Applies pending Prisma migrations to easytive_test before the first test.
    globalSetup: "test/global-setup.ts",
    env: { NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL },
  },
});
