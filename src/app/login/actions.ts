"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { endSession, requestEmailCode, startSession, verifyEmailCode, type RequestCodeResult } from "@/lib/auth";
import { normalizeEmail } from "@/lib/email";
import { getShopByOwner } from "@/lib/repo";

import { DEV_CODE_COOKIE, EMAIL_COOKIE } from "./cookies";

export type FormState = { error: string | null };

const COOKIE = { httpOnly: true, sameSite: "lax", path: "/" } as const;

/** The message for a code that could not be sent, or null when it went out. */
function sendError(res: RequestCodeResult): string | null {
  if (res.ok || res.error === "too_soon") return null;
  return res.error === "not_configured"
    ? "إرسال الإيميل غير مفعّل بعد. تواصل مع الدعم."
    : "تعذّر إرسال الرمز الآن. تأكد من الإيميل وحاول بعد قليل.";
}

export async function requestCodeAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!email) return { error: "البريد الإلكتروني غير صحيح. مثال: name@gmail.com" };

  const res = await requestEmailCode(email);
  const error = sendError(res);
  if (error) return { error };
  const store = await cookies();
  store.set(EMAIL_COOKIE, email, { ...COOKIE, maxAge: 900 });
  if (!res.ok) redirect(`/login/verify?wait=${res.error === "too_soon" ? res.waitSec : 0}`); // sent recently: enter it
  if (res.devCode) store.set(DEV_CODE_COOKIE, res.devCode, { ...COOKIE, maxAge: 600 });
  redirect("/login/verify");
}

export async function verifyCodeAction(_: FormState, formData: FormData): Promise<FormState> {
  const store = await cookies();
  const email = store.get(EMAIL_COOKIE)?.value;
  if (!email) redirect("/login");
  const code = String(formData.get("code") ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");

  const res = await verifyEmailCode(email, code);
  if (!res.ok) {
    if (res.error === "wrong") return { error: "الرمز غير صحيح. حاول مرة أخرى." };
    if (res.error === "locked") return { error: "محاولات كثيرة. اطلب رمزاً جديداً." };
    return { error: "انتهت صلاحية الرمز. اطلب رمزاً جديداً." };
  }

  store.delete(EMAIL_COOKIE);
  store.delete(DEV_CODE_COOKIE);
  await startSession(res.ownerId);
  redirect((await getShopByOwner(res.ownerId)) ? "/dashboard" : "/setup");
}

export async function resendCodeAction(): Promise<void> {
  const store = await cookies();
  const email = store.get(EMAIL_COOKIE)?.value;
  if (!email) redirect("/login");
  const res = await requestEmailCode(email);
  if (!res.ok) redirect(res.error === "too_soon" ? `/login/verify?wait=${res.waitSec}` : "/login/verify?failed=1");
  if (res.devCode) store.set(DEV_CODE_COOKIE, res.devCode, { ...COOKIE, maxAge: 600 });
  redirect("/login/verify?sent=1");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
