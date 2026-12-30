import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Logger } from "pino";

export type Email = { to: string; subject: string; text: string };
export type SendEmail = (email: Email) => Promise<void>;

/**
 * Stand-in until a real sender is chosen (Phase 5): each email becomes a text
 * file in server/.outbox (not in git). The log names the file only, because the
 * email holds an address and a sign-in link. `print` also shows the whole email;
 * createApp passes it in development only.
 */
export function emailToFiles(logger: Logger, { dir = path.join(import.meta.dirname, "../../.outbox"), print }: { dir?: string; print?: (text: string) => void } = {}): SendEmail {
  return async ({ to, subject, text }) => {
    const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID().slice(0, 8)}.txt`);
    await mkdir(dir, { recursive: true });
    const content = `To: ${to}\nSubject: ${subject}\n\n${text}\n`;
    await writeFile(file, content, { mode: 0o600 });
    logger.info({ file }, "email saved to a file instead of being sent");
    print?.(`\n----- email (not sent) -----\n${content}----------------------------\n`);
  };
}
