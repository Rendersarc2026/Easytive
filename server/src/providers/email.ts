import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Logger } from "pino";

export type Email = { to: string; subject: string; text: string };
export type SendEmail = (email: Email) => Promise<void>;

/**
 * Stand-in until a real sender is chosen (Phase 5): each email becomes a text
 * file in server/.outbox (not in git). The log names the file only, because the
 * email holds an address and a sign-in link.
 */
export function emailToFiles(logger: Logger, dir = path.join(import.meta.dirname, "../../.outbox")): SendEmail {
  return async ({ to, subject, text }) => {
    const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID().slice(0, 8)}.txt`);
    await mkdir(dir, { recursive: true });
    await writeFile(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
    logger.info({ file }, "email saved to a file instead of being sent");
  };
}
