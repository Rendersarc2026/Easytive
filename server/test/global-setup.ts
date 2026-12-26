import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

export default function setup(project: TestProject) {
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: project.config.root,
    env: { ...process.env, ...project.config.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    encoding: "utf8",
    stdio: ["ignore", "ignore", "inherit"],
  });
}
