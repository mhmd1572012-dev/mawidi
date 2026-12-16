import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { BackIcon, Brand } from "@/components/brand";
import { CODE_LENGTH, showCodeOnScreen } from "@/lib/auth";
import { requireOwner } from "@/lib/guard";
import { toArabicDigits } from "@/lib/format";
import { DEV_CODE_COOKIE } from "@/app/login/cookies";
import { CodeForm } from "@/app/login/verify/code-form";
import { changeLinkEmailAction, verifyLinkCodeAction } from "../actions";
import { LINK_EMAIL_COOKIE } from "../cookies";
import { LinkEmailForm } from "./link-form";

export const metadata = { title: "البريد الإلكتروني – موعدي" };

export default function AccountEmailPage() {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-6 pt-8 pb-8 flex flex-col gap-5">
      <Brand />
      <Suspense fallback={<p className="text-muted">جارٍ التحميل…</p>}>
        <AccountEmail />
      </Suspense>
    </main>
  );
}

async function AccountEmail() {
  const owner = await requireOwner();
  const store = await cookies();
  const pending = store.get(LINK_EMAIL_COOKIE)?.value;
  const devCode = showCodeOnScreen() ? store.get(DEV_CODE_COOKIE)?.value : undefined;

  return (
    <>
      <div className="flex items-center gap-2">
        <Link href="/dashboard" aria-label="رجوع" className="size-11 rounded-full bg-white border border-line grid place-items-center text-ink">
          <BackIcon />
        </Link>
        <h1 className="text-xl font-bold">البريد الإلكتروني</h1>
      </div>
      <p className="text-sm text-muted leading-relaxed">
        بريدك هو طريقة دخولك لحسابك واستعادته إذا خرجت منه، وتصلك عليه إشعارات الحجوزات الجديدة والإلغاء.
      </p>
      {owner.email && !pending && (
        <p className="rounded-2xl bg-white border border-line p-3 text-sm">
          بريدك الحالي: <span dir="ltr" className="font-semibold">{owner.email}</span>
        </p>
      )}
      {pending ? (
        <>
          <p className="text-sm text-muted leading-relaxed">
            أرسلنا رمزاً من {toArabicDigits(CODE_LENGTH)} أرقام إلى{" "}
            <span dir="ltr" className="font-semibold text-ink">{pending}</span>. إن لم تجده فابحث في مجلد Spam.
          </p>
          {devCode && (
            <p className="rounded-xl border border-dashed border-[#C9C5BC] p-3 text-sm">
              وضع التطوير: الرمز هو <span dir="ltr" className="font-bold tracking-widest">{devCode}</span>
            </p>
          )}
          <CodeForm length={CODE_LENGTH} verify={verifyLinkCodeAction} />
          <form action={changeLinkEmailAction}>
            <button type="submit" className="h-11 text-sm font-semibold text-brand">تغيير البريد</button>
          </form>
        </>
      ) : (
        <LinkEmailForm current={owner.email} />
      )}
    </>
  );
}
