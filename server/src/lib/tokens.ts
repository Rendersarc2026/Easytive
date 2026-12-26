import { createHash, randomBytes } from "node:crypto";

/** A random token for a cookie or link. Only its hash is stored. */
export const newToken = (): string => randomBytes(32).toString("base64url");
export const hashToken = (token: string): Buffer<ArrayBuffer> => Buffer.from(createHash("sha256").update(token).digest());
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
