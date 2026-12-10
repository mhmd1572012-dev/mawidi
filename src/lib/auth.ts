// Phone login for shop owners: a one-time code sent on WhatsApp, then a session cookie.
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { db } from "./db";

export const SESSION_COOKIE = "mawidi_session";
const SESSION_DAYS = 30;
const CODE_TTL_MIN = 10;
const RESEND_AFTER_SEC = 60;
const MAX_ATTEMPTS = 5;
export const CODE_LENGTH = 6;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** Until WhatsApp is connected, the code is shown on screen in development only. */
export function showCodeOnScreen(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.MAWIDI_SHOW_OTP === "1";
}

export type RequestCodeResult =
  | { ok: true; devCode?: string }
  | { ok: false; error: "too_soon"; waitSec: number };

export function requestLoginCode(phone: string): RequestCodeResult {
  const existing = db.prepare("SELECT created_at FROM login_codes WHERE phone = ?").get(phone) as
    | { created_at: string }
    | undefined;
  if (existing) {
    const age = (Date.now() - Date.parse(existing.created_at)) / 1000;
    if (age < RESEND_AFTER_SEC) return { ok: false, error: "too_soon", waitSec: Math.ceil(RESEND_AFTER_SEC - age) };
  }
  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
  const now = new Date();
  db.prepare(
    `INSERT INTO login_codes (phone, code_hash, attempts, created_at, expires_at) VALUES (?, ?, 0, ?, ?)
     ON CONFLICT (phone) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0,
       created_at = excluded.created_at, expires_at = excluded.expires_at`,
  ).run(phone, sha256(`${phone}:${code}`), now.toISOString(), new Date(now.getTime() + CODE_TTL_MIN * 60_000).toISOString());

  // TODO(whatsapp): send `رمز الدخول إلى موعدي: ${code}` through the WhatsApp Business API.
  return { ok: true, devCode: showCodeOnScreen() ? code : undefined };
}

export type VerifyResult = { ok: true; ownerId: number } | { ok: false; error: "wrong" | "expired" | "locked" };

export function verifyLoginCode(phone: string, code: string): VerifyResult {
  const row = db.prepare("SELECT code_hash, attempts, expires_at FROM login_codes WHERE phone = ?").get(phone) as
    | { code_hash: string; attempts: number; expires_at: string }
    | undefined;
  if (!row || Date.parse(row.expires_at) < Date.now()) return { ok: false, error: "expired" };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: "locked" };

  const given = Buffer.from(sha256(`${phone}:${code}`));
  const expected = Buffer.from(row.code_hash);
  if (!timingSafeEqual(given, expected)) {
    db.prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE phone = ?").run(phone);
    return { ok: false, error: row.attempts + 1 >= MAX_ATTEMPTS ? "locked" : "wrong" };
  }

  db.prepare("DELETE FROM login_codes WHERE phone = ?").run(phone);
  db.prepare("INSERT INTO owners (phone) VALUES (?) ON CONFLICT (phone) DO NOTHING").run(phone);
  const owner = db.prepare("SELECT id FROM owners WHERE phone = ?").get(phone) as { id: number };
  return { ok: true, ownerId: owner.id };
}

export async function startSession(ownerId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db.prepare("INSERT INTO sessions (token_hash, owner_id, expires_at) VALUES (?, ?, ?)").run(
    sha256(token),
    ownerId,
    expires.toISOString(),
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && !process.env.MAWIDI_INSECURE_COOKIES,
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  store.delete(SESSION_COOKIE);
}

export type Owner = { id: number; phone: string };

/** The signed-in owner, or null. */
export async function currentOwner(): Promise<Owner | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await io(); // reads the database and the clock
  const row = db
    .prepare(
      `SELECT o.id, o.phone, s.expires_at FROM sessions s JOIN owners o ON o.id = s.owner_id WHERE s.token_hash = ?`,
    )
    .get(sha256(token)) as { id: number; phone: string; expires_at: string } | undefined;
  if (!row || Date.parse(row.expires_at) < Date.now()) return null;
  return { id: row.id, phone: row.phone };
}
