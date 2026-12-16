import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BackIcon, Brand } from "@/components/brand";
import { CODE_LENGTH, showCodeOnScreen } from "@/lib/auth";
import { toArabicDigits } from "@/lib/format";
import { DEV_CODE_COOKIE, EMAIL_COOKIE } from "../cookies";
import { resendCodeAction } from "../actions";
import { CodeForm } from "./code-form";

export const metadata = { title: "رمز التحقق – موعدي" };

export default function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-6 pt-8 pb-8 flex flex-col gap-5">
      <Brand />
      <Suspense fallback={<p className="text-muted">جارٍ التحميل…</p>}>
        <Verify searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Verify({ searchParams }: { searchParams: PageProps<"/login/verify">["searchParams"] }) {
  const store = await cookies();
  const email = store.get(EMAIL_COOKIE)?.value;
  if (!email) redirect("/login");
  const devCode = showCodeOnScreen() ? store.get(DEV_CODE_COOKIE)?.value : undefined;
  const { wait, sent, failed } = await searchParams;
  const waitSec = Number(wait) || 0;

  return (
    <>
      <div className="flex items-center gap-2">
        <Link href="/login" aria-label="تغيير البريد" className="size-11 rounded-full bg-white border border-line grid place-items-center text-ink">
          <BackIcon />
        </Link>
        <h1 className="text-xl font-bold">أدخل رمز التحقق</h1>
      </div>
      <p className="text-sm text-muted leading-relaxed">
        أرسلنا رمزاً من {toArabicDigits(CODE_LENGTH)} أرقام إلى بريدك{" "}
        <span dir="ltr" className="font-semibold text-ink">{email}</span>. إن لم تجده فابحث في مجلد الرسائل غير المرغوب فيها (Spam).
      </p>
      {waitSec > 0 && (
        <p className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">
          أرسلنا لك رمزاً قبل قليل. استخدمه، أو اطلب رمزاً جديداً بعد {toArabicDigits(waitSec)} ثانية.
        </p>
      )}
      {failed && (
        <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">تعذّر إرسال الرمز الآن. حاول بعد قليل.</p>
      )}
      {sent && <p className="rounded-xl bg-wa text-wa-ink p-3 text-sm">أرسلنا رمزاً جديداً.</p>}
      {devCode && (
        <p className="rounded-xl border border-dashed border-[#C9C5BC] p-3 text-sm">
          وضع التطوير (الإيميل غير مربوط): الرمز هو{" "}
          <span dir="ltr" className="font-bold tracking-widest">{devCode}</span>
        </p>
      )}
      <CodeForm length={CODE_LENGTH} />
      <form action={resendCodeAction}>
        <button type="submit" className="h-11 text-sm font-semibold text-brand">لم يصلك الرمز؟ أرسل رمزاً جديداً</button>
      </form>
    </>
  );
}
