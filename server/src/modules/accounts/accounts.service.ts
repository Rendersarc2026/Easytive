import type { Db } from "../../db.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { hashToken, newToken } from "../../lib/tokens.js";
import { ApiError } from "../../middleware/errors.js";
import type { Customer } from "../../middleware/shopper.js";
import type { SendEmail } from "../../providers/email.js";
import { isBlocked } from "../customers/blocks.js";

type Mailer = { send: SendEmail; siteUrl: string };
type Purpose = "sign_up" | "reset";

const HOUR = 3_600_000;
const LINK_HOURS: Record<Purpose, number> = { sign_up: 24, reset: 1 };
const seen = { id: true, email: true, name: true } as const;

async function newLink(db: Db, email: string, purpose: Purpose, siteUrl: string): Promise<string> {
  const token = newToken();
  await db.emailLink.create({ data: { tokenHash: hashToken(token), email, purpose, expiresAt: new Date(Date.now() + LINK_HOURS[purpose] * HOUR) } });
  // After the #, so it is never sent to a server, and so never logged.
  return `${siteUrl}/account/password#token=${token}${purpose === "sign_up" ? "&new" : ""}`;
}

/**
 * Emails a link for a new account or a new password. One email goes out
 * whatever the case, and the caller answers the same: only the owner of the
 * address learns whether it has an account.
 */
export async function sendLink(db: Db, { send, siteUrl }: Mailer, email: string, purpose: Purpose): Promise<void> {
  const customer = await db.customer.findUnique({ where: { email }, select: { isActive: true } });
  if ((customer && !customer.isActive) || (await isBlocked(db, email))) return;

  if (purpose === "sign_up" && !customer) {
    const link = await newLink(db, email, "sign_up", siteUrl);
    return send({
      to: email,
      subject: "Finish creating your Easytive account",
      text: `Open this link to choose a password and finish creating your account:\n\n${link}\n\nIt works once, for the next 24 hours. If you did not ask for this, ignore this email and no account will be made.`,
    });
  }
  if (!customer) {
    return send({
      to: email,
      subject: "About your Easytive password",
      text: `Someone asked for a new password for this email address, but there is no account with it. If that was you, you may have used another address, or you can create an account:\n\n${siteUrl}/account\n\nIf it was not you, ignore this email.`,
    });
  }
  const link = await newLink(db, email, "reset", siteUrl);
  return send(
    purpose === "sign_up"
      ? {
          to: email,
          subject: "You already have an Easytive account",
          text: `You already have an account with this email address. Sign in here:\n\n${siteUrl}/account\n\nIf you have forgotten your password, choose a new one with this link. It works once, for the next hour:\n\n${link}\n\nIf you did not ask for this, ignore this email. Nothing has changed.`,
        }
      : {
          to: email,
          subject: "Choose a new Easytive password",
          text: `Open this link to choose a new password:\n\n${link}\n\nIt works once, for the next hour. If you did not ask for this, ignore this email. Your password has not changed.`,
        },
  );
}

const expired = () => new ApiError(400, "link_expired", "This link has expired or was already used. Ask for a new one.");

/** Uses up an emailed link: makes the account if it is new, sets the password, and ends every other session. */
export async function setPassword(db: Db, input: { token: string; password: string; name?: string | undefined }): Promise<Customer> {
  const usable = { tokenHash: hashToken(input.token), isActive: true, usedAt: null, expiresAt: { gt: new Date() } };
  const link = await db.emailLink.findFirst({ where: usable, select: { email: true } });
  if (!link) throw expired();
  const { email } = link;
  const existing = await db.customer.findUnique({ where: { email }, select: { isActive: true } });
  if (existing && !existing.isActive) throw expired();
  if (!existing && !input.name) throw new ApiError(400, "name_needed", "Tell us your name to create the account.");
  if (input.password.trim().toLowerCase() === email) throw new ApiError(400, "password_is_email", "Choose a password that is not your email address.");

  const passwordHash = await hashPassword(input.password);
  return db.$transaction(async (tx) => {
    // Claimed in one statement: of two uses at once, one gets nothing.
    const claimed = await tx.emailLink.updateMany({ where: usable, data: { usedAt: new Date() } });
    if (!claimed.count || (await isBlocked(tx, email))) throw expired();
    await tx.emailLink.updateMany({ where: { email, usedAt: null }, data: { isActive: false } });
    const customer = await tx.customer.upsert({ where: { email }, create: { email, name: input.name ?? "", passwordHash }, update: { passwordHash }, select: seen });
    await tx.customerSession.updateMany({ where: { customerId: customer.id, isActive: true }, data: { isActive: false } });
    return customer;
  });
}

export async function signIn(db: Db, email: string, password: string): Promise<Customer> {
  const customer = await db.customer.findFirst({ where: { email, isActive: true }, select: { ...seen, passwordHash: true } });
  if (!(await verifyPassword(password, customer?.passwordHash)) || !customer) throw new ApiError(401, "wrong_details", "That email and password don't match an account.");
  // Only after the right password, so nobody else can find out.
  if (await isBlocked(db, email)) throw new ApiError(403, "blocked", "This account can't be used. Please contact us if you think this is a mistake.");
  return { id: customer.id, email: customer.email, name: customer.name };
}
