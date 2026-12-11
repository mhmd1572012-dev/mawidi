import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { formatDateAr, formatDuration, formatMinutes, formatPrice } from "@/lib/format";
import { getBookingByCode, getShopBySlug } from "@/lib/repo";
import { cancelAction } from "../../actions";

export default function BookingPage({ params }: PageProps<"/[slug]/b/[code]">) {
  return (
    <Suspense fallback={<div className="p-10 text-center text-muted">جارٍ التحميل…</div>}>
      <BookingDetails params={params} />
    </Suspense>
  );
}

async function BookingDetails({ params }: { params: PageProps<"/[slug]/b/[code]">["params"] }) {
  const { slug, code } = await params;
  await io();
  const shop = await getShopBySlug(slug);
  if (!shop) notFound();
  const b = await getBookingByCode(shop.id, code);
  if (!b) notFound();

  const cancelled = b.status === "cancelled";
  const rows: [string, string][] = [
    ["المحل", shop.name],
    ["الخدمة", b.services],
    ["العنوان", shop.address || shop.district],
    ["المبلغ", `${formatPrice(b.total_price)} · الدفع في المحل`],
  ];

  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-12 pb-8 flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className={`size-20 rounded-full grid place-items-center ${cancelled ? "bg-[#ECEAE4]" : "bg-[#DCEDEA]"}`}>
          <div className={`size-14 rounded-full grid place-items-center ${cancelled ? "bg-muted" : "bg-brand"}`}>
            {cancelled ? (
              <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            ) : (
              <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
            )}
          </div>
        </div>
        <h1 className="text-2xl font-bold">{cancelled ? "تم إلغاء الحجز" : "تم تأكيد حجزك"}</h1>
        <p className="text-muted leading-relaxed">
          {cancelled
            ? "إذا غيّرت رأيك تقدر تحجز موعداً جديداً في أي وقت."
            : "أرسلنا التفاصيل إلى واتساب، وسنذكّرك قبل الموعد بساعتين."}
        </p>
      </div>

      <div className="rounded-2xl bg-white border border-line p-5 flex flex-col gap-3.5">
        <div className="flex flex-col">
          <span className="text-base font-bold">{formatDateAr(b.date)}</span>
          <span className="text-sm text-muted">
            الساعة {formatMinutes(b.start_min)} · {formatDuration(b.end_min - b.start_min)}
          </span>
        </div>
        <div className="h-px bg-[#ECEAE4]" />
        <dl className="flex flex-col gap-2.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-muted">{k}</dt>
              <dd className="font-semibold text-left">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex-1" />

      {cancelled ? (
        <Link href={`/${shop.slug}`} className="h-13 rounded-2xl bg-brand text-white font-semibold grid place-items-center">
          احجز موعداً جديداً
        </Link>
      ) : (
        <form action={cancelAction} className="flex flex-col gap-2.5">
          <input type="hidden" name="slug" value={shop.slug} />
          <input type="hidden" name="code" value={b.code} />
          <Link href={`/${shop.slug}`} className="h-13 rounded-2xl bg-brand text-white font-semibold grid place-items-center">
            حجز موعد آخر
          </Link>
          <button type="submit" className="h-12 rounded-2xl bg-white border border-line font-semibold">
            إلغاء الحجز
          </button>
        </form>
      )}
    </main>
  );
}
