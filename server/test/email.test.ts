import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createLogger } from "../src/logger.js";
import { emailToFiles } from "../src/providers/email.js";

const message = { to: "asha@example.com", subject: "Hello", text: "Open http://localhost:3000/account/password#token=secret" };
let dir: string;
let log: string;
const logger = createLogger("info", { write: (line: string) => void (log += line) });

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "outbox-"));
  log = "";
});
afterEach(() => rm(dir, { recursive: true }));

test("saves the email to a file and keeps the address and link out of the log", async () => {
  await emailToFiles(logger, { dir })(message);
  const [file] = await readdir(dir);
  expect(await readFile(path.join(dir, file!), "utf8")).toContain(message.text);
  expect(log).toContain(file);
  expect(log).not.toContain("secret");
  expect(log).not.toContain(message.to);
});

test("shows the whole email in the terminal when asked to", async () => {
  let shown = "";
  await emailToFiles(logger, { dir, print: (text) => void (shown += text) })(message);
  expect(shown).toContain(message.to);
  expect(shown).toContain(message.subject);
  expect(shown).toContain(message.text);
  expect(log).not.toContain("secret");
});
