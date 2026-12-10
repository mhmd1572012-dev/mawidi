import { Suspense } from "react";
import Link from "next/link";
import { requireShop } from "@/lib/guard";
import { BASE_URL } from "@/lib/notify";
import { CopyLink } from "@/app/dashboard/copy-link";
import { Steps } from "../steps";

export const metadata = { title: "محلك جاهز – موعدي" };

export default function ReadyPage() {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-4 pb-7 flex flex-col gap-5">
      <Suspense fallback={<p className="text-muted">جارٍ التحميل…</p>}>
        <Step3 />
      </Suspense>
    </main>
  );
}

async function Step3() {
  const { shop } = await requireShop();
  const link = `${BASE_URL}/${shop.slug}`;
  const shareText = `احجز موعدك في ${shop.name} من هنا: ${link}`;

  return (
    <>
      <Steps step={3} back="/setup/services" />
      <div className="flex flex-col items-center gap-2.5 text-center pt-1">
        <div className="size-18 rounded-full bg-[#DCEDEA] grid place-items-center">
          <div className="size-12.5 rounded-full bg-brand grid place-items-center">
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
          </div>
        </div>
        <h1 className="text-2xl font-bold">محلك جاهز لاستقبال الحجوزات</h1>
        <p className="text-sm text-muted">شارك الرابط مع زبائنك، وكل حجز سيصلك مباشرة.</p>
      </div>

      <div className="rounded-2xl bg-white border border-line p-3.5 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span dir="ltr" className="flex-1 min-w-0 truncate text-right font-bold">{link.replace(/^https?:\/\//, "")}</span>
          <CopyLink url={link} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="h-14 rounded-xl bg-wa text-wa-ink text-sm font-semibold grid place-items-center"
          >
            مشاركة على واتساب
          </a>
          <Link href={`/${shop.slug}`} className="h-14 rounded-xl bg-sand text-ink text-sm font-semibold grid place-items-center">
            شاهد صفحة الحجز
          </Link>
        </div>
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className="font-bold">لتصلك أول الحجوزات بسرعة</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {["ضع الرابط في بايو إنستغرام", "أرسله لزبائنك على واتساب", "اطبعه وعلّقه عند الكاشير"].map((t) => (
            <li key={t} className="flex items-center gap-2.5 min-h-8">
              <span className="size-2 rounded-full bg-brand" aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex-1" />
      <Link href="/dashboard" className="h-14 rounded-2xl bg-brand text-white font-semibold grid place-items-center">
        الذهاب إلى لوحة التحكم
      </Link>
    </>
  );
}
