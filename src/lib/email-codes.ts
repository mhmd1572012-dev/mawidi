// One-time email codes: how owners sign in, recover their account, and add or
// change their email. No Next.js imports, so the tests can load it directly.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { emailConfig, EmailError, sendEmail, type EmailConfig, type EmailMessage } from "./email";
import { loginCodeEmail } from "./email-templates";

const CODE_TTL_MIN = 10;
const RESEND_AFTER_SEC = 60;
const MAX_ATTEMPTS = 5;
export const CODE_LENGTH = 6;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** In development without email settings the code is shown on screen. Never in production. */
export function showCodeOnScreen(): boolean {
  return process.env.NODE_ENV !== "production" && emailConfig() === null;
}

export type RequestCodeResult =
  | { ok: true; devCode?: string }
  | { ok: false; error: "too_soon"; waitSec: number }
  | { ok: false; error: "not_configured" | "send_failed" };

type CodeDeps = { config?: EmailConfig | null; send?: (cfg: EmailConfig, msg: EmailMessage) => Promise<string> };

/**
 * Create a code for `email` and send it. With `linkOwnerId`, verifying the code
 * sets that owner's email instead of signing in.
 */
export async function requestEmailCode(
  email: string,
  opts: { linkOwnerId?: number } & CodeDeps = {},
): Promise<RequestCodeResult> {
  const cfg = opts.config === undefined ? emailConfig() : opts.config;
  const devMode = cfg === null && process.env.NODE_ENV !== "production";
  if (!cfg && !devMode) return { ok: false, error: "not_configured" };

  const existing = await db.get<{ created_at: string }>("SELECT created_at FROM email_codes WHERE email = ?", [email]);
  if (existing) {
    const age = (Date.now() - Date.parse(existing.created_at)) / 1000;
    if (age < RESEND_AFTER_SEC) return { ok: false, error: "too_soon", waitSec: Math.ceil(RESEND_AFTER_SEC - age) };
  }
  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
  const now = new Date();
  await db.run(
    `INSERT INTO email_codes (email, code_hash, attempts, owner_id, created_at, expires_at) VALUES (?, ?, 0, ?, ?, ?)
     ON CONFLICT (email) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0, owner_id = excluded.owner_id,
       created_at = excluded.created_at, expires_at = excluded.expires_at`,
    [
      email,
      sha256(`${email}:${code}`),
      opts.linkOwnerId ?? null,
      now.toISOString(),
      new Date(now.getTime() + CODE_TTL_MIN * 60_000).toISOString(),
    ],
  );

  if (!cfg) return { ok: true, devCode: code };
  try {
    await (opts.send ?? sendEmail)(cfg, loginCodeEmail(email, code, CODE_TTL_MIN));
  } catch (err) {
    // Let them ask again at once rather than wait for a code that never came.
    await db.run("DELETE FROM email_codes WHERE email = ?", [email]);
    console.error(`[email] login code not sent: ${err instanceof EmailError ? err.message : String(err)}`);
    return { ok: false, error: "send_failed" };
  }
  return { ok: true };
}

export type VerifyResult =
  | { ok: true; ownerId: number; linked: boolean }
  | { ok: false; error: "wrong" | "expired" | "locked" | "taken" };

export async function verifyEmailCode(email: string, code: string): Promise<VerifyResult> {
  const row = await db.get<{ code_hash: string; attempts: number; expires_at: string; owner_id: number | null }>(
    "SELECT code_hash, attempts, expires_at, owner_id FROM email_codes WHERE email = ?",
    [email],
  );
  if (!row || Date.parse(row.expires_at) < Date.now()) return { ok: false, error: "expired" };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: "locked" };

  const given = Buffer.from(sha256(`${email}:${code}`));
  const expected = Buffer.from(row.code_hash);
  if (!timingSafeEqual(given, expected)) {
    await db.run("UPDATE email_codes SET attempts = attempts + 1 WHERE email = ?", [email]);
    return { ok: false, error: row.attempts + 1 >= MAX_ATTEMPTS ? "locked" : "wrong" };
  }

  // Deleting the code is the claim: if two requests race, only one gets a row back.
  if ((await db.run("DELETE FROM email_codes WHERE email = ? AND code_hash = ?", [email, row.code_hash])) === 0) {
    return { ok: false, error: "expired" };
  }

  if (row.owner_id !== null) {
    const other = await db.get<{ id: number }>("SELECT id FROM owners WHERE email = ? AND id != ?", [email, row.owner_id]);
    if (other) return { ok: false, error: "taken" };
    await db.run("UPDATE owners SET email = ? WHERE id = ?", [email, row.owner_id]);
    return { ok: true, ownerId: row.owner_id, linked: true };
  }

  const owner = await db.get<{ id: number }>(
    "INSERT INTO owners (email) VALUES (?) ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING id",
    [email],
  );
  return { ok: true, ownerId: owner!.id, linked: false };
}
