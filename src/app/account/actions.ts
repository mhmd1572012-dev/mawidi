"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requestEmailCode, verifyEmailCode } from "@/lib/auth";
import { normalizeEmail } from "@/lib/email";
import { requireOwner } from "@/lib/guard";
import type { FormState } from "@/app/login/actions";
import { DEV_CODE_COOKIE } from "@/app/login/cookies";
import { LINK_EMAIL_COOKIE } from "./cookies";

const COOKIE = { httpOnly: true, sameSite: "lax", path: "/" } as const;

export async function requestLinkCodeAction(_: FormState, formData: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!email) return { error: "البريد الإلكتروني غير صحيح. مثال: name@gmail.com" };
  if (email === owner.email) return { error: "هذا هو بريدك الحالي." };

  const res = await requestEmailCode(email, { linkOwnerId: owner.id });
  if (!res.ok && res.error !== "too_soon") {
    return {
      error: res.error === "not_configured" ? "إرسال الإيميل غير مفعّل بعد." : "تعذّر إرسال الرمز الآن. حاول بعد قليل.",
    };
  }
  const store = await cookies();
  store.set(LINK_EMAIL_COOKIE, email, { ...COOKIE, maxAge: 900 });
  if (res.ok && res.devCode) store.set(DEV_CODE_COOKIE, res.devCode, { ...COOKIE, maxAge: 600 });
  redirect("/account/email");
}

export async function verifyLinkCodeAction(_: FormState, formData: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const store = await cookies();
  const email = store.get(LINK_EMAIL_COOKIE)?.value;
  if (!email) redirect("/account/email");
  const code = String(formData.get("code") ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");

  const res = await verifyEmailCode(email, code);
  if (!res.ok) {
    if (res.error === "wrong") return { error: "الرمز غير صحيح. حاول مرة أخرى." };
    if (res.error === "locked") return { error: "محاولات كثيرة. اطلب رمزاً جديداً." };
    if (res.error === "taken") return { error: "هذا البريد مربوط بحساب آخر." };
    return { error: "انتهت صلاحية الرمز. اطلب رمزاً جديداً." };
  }
  if (!res.linked || res.ownerId !== owner.id) return { error: "انتهت صلاحية الرمز. اطلب رمزاً جديداً." };
  store.delete(LINK_EMAIL_COOKIE);
  store.delete(DEV_CODE_COOKIE);
  redirect("/dashboard?email=1");
}

export async function changeLinkEmailAction(): Promise<void> {
  (await cookies()).delete(LINK_EMAIL_COOKIE);
  redirect("/account/email");
}
