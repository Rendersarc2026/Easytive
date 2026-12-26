import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

// Argon2id with the same cost and stored form as the admin's src/lib/password.ts
// (kept apart because this package builds on its own).
const COST = { m: 65536, t: 3, p: 4 };
const STORED = /^\$argon2id\$v=19\$m=(\d{1,6}),t=(\d),p=(\d)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

const b64 = (buf: Buffer) => buf.toString("base64").replace(/=+$/, "");

const derive = (password: string, nonce: Buffer, cost: typeof COST, tagLength: number) =>
  new Promise<Buffer>((resolve, reject) => {
    // NFKC: the same typed password hashes the same on every keyboard.
    argon2("argon2id", { message: password.normalize("NFKC"), nonce, memory: cost.m, passes: cost.t, parallelism: cost.p, tagLength }, (err, key) => (err ? reject(err) : resolve(key)));
  });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `$argon2id$v=19$m=${COST.m},t=${COST.t},p=${COST.p}$${b64(salt)}$${b64(await derive(password, salt, COST, 32))}`;
}

let decoy: Promise<string> | undefined;

/** With no stored hash (no such account) it does the same work, so the time taken gives nothing away. */
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  decoy ??= hashPassword(randomBytes(16).toString("hex"));
  const match = STORED.exec(stored ?? (await decoy));
  if (!match) return false;
  const expected = Buffer.from(match[5]!, "base64");
  const actual = await derive(password, Buffer.from(match[4]!, "base64"), { m: Number(match[1]), t: Number(match[2]), p: Number(match[3]) }, expected.length);
  return timingSafeEqual(actual, expected) && stored !== undefined;
}
