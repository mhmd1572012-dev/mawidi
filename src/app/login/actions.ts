"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { endSession, requestLoginCode, startSession, verifyLoginCode } from "@/lib/auth";
import { normalizePhone } from "@/lib/format";
import { getShopByOwner } from "@/lib/repo";

import { DEV_CODE_COOKIE, PHONE_COOKIE } from "./cookies";

export type FormState = { error: string | null };

export async function requestCodeAction(_: FormState, formData: FormData): Promise<FormState> {
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "رقم الجوال غير صحيح. مثال: 05XXXXXXXX" };

  const res = await requestLoginCode(phone);
  if (!res.ok && res.error !== "too_soon") return { error: sendErrorText(res.error) };
  const store = await cookies();
  if (!res.ok) {
    // A code was sent recently: let them enter it instead of sending another.
    store.set(PHONE_COOKIE, phone, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 900 });
    redirect(`/login/verify?wait=${res.waitSec}`);
  }
  store.set(PHONE_COOKIE, phone, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 900 });
  if (res.devCode) store.set(DEV_CODE_COOKIE, res.devCode, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  redirect("/login/verify");
}

function sendErrorText(error: "send_failed" | "unavailable"): string {
  return error === "send_failed"
    ? "تعذّر إرسال الرمز على واتساب. تأكد أن الرقم عليه واتساب وحاول بعد قليل."
    : "الدخول متوقف مؤقتاً لأن إرسال الرموز غير مفعّل. تواصل مع الدعم.";
}

export async function verifyCodeAction(_: FormState, formData: FormData): Promise<FormState> {
  const store = await cookies();
  const phone = store.get(PHONE_COOKIE)?.value;
  if (!phone) redirect("/login");
  const code = String(formData.get("code") ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");

  const res = await verifyLoginCode(phone, code);
  if (!res.ok) {
    if (res.error === "wrong") return { error: "الرمز غير صحيح. حاول مرة أخرى." };
    if (res.error === "locked") return { error: "محاولات كثيرة. اطلب رمزاً جديداً." };
    return { error: "انتهت صلاحية الرمز. اطلب رمزاً جديداً." };
  }

  store.delete(PHONE_COOKIE);
  store.delete(DEV_CODE_COOKIE);
  await startSession(res.ownerId);
  redirect((await getShopByOwner(res.ownerId)) ? "/dashboard" : "/setup");
}

export async function resendCodeAction(): Promise<void> {
  const store = await cookies();
  const phone = store.get(PHONE_COOKIE)?.value;
  if (!phone) redirect("/login");
  const res = await requestLoginCode(phone);
  if (!res.ok) redirect(res.error === "too_soon" ? `/login/verify?wait=${res.waitSec}` : "/login/verify?failed=1");
  if (res.devCode) store.set(DEV_CODE_COOKIE, res.devCode, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  redirect("/login/verify?sent=1");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
