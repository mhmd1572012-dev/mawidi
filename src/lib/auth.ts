// Owner login by email: a one-time code sent to the owner's email, then a
// session cookie. The same code is how a forgotten account is recovered, and
// how a signed-in owner adds or changes their email.
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { db } from "./db";

export const SESSION_COOKIE = "mawidi_session";
const SESSION_DAYS = 30;
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export { CODE_LENGTH, requestEmailCode, showCodeOnScreen, verifyEmailCode } from "./email-codes";
export type { RequestCodeResult, VerifyResult } from "./email-codes";

export async function startSession(ownerId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.run("INSERT INTO sessions (token_hash, owner_id, expires_at) VALUES (?, ?, ?)", [
    sha256(token),
    ownerId,
    expires.toISOString(),
  ]);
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
  if (token) await db.run("DELETE FROM sessions WHERE token_hash = ?", [sha256(token)]);
  store.delete(SESSION_COOKIE);
}

export type Owner = { id: number; phone: string | null; email: string | null };

/** The signed-in owner, or null. */
export async function currentOwner(): Promise<Owner | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await io(); // reads the database and the clock
  const row = await db.get<{ id: number; phone: string | null; email: string | null; expires_at: string }>(
    "SELECT o.id, o.phone, o.email, s.expires_at FROM sessions s JOIN owners o ON o.id = s.owner_id WHERE s.token_hash = ?",
    [sha256(token)],
  );
  if (!row || Date.parse(row.expires_at) < Date.now()) return null;
  return { id: row.id, phone: row.phone, email: row.email };
}
