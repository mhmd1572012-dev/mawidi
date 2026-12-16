import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { formatDateAr, formatMinutes, formatPrice, nowInZone, toArabicDigits } from "@/lib/format";
import {
  countBookingsThisMonth,
  getBookingsForDay,
  getPendingMessages,
  getServices,
  getSlots,
  type BookingRow,
  type BookingStatus,
} from "@/lib/repo";
import { BASE_URL } from "@/lib/notify";
import { emailConfig } from "@/lib/email";
import { setStatusAction } from "./actions";
import { requireShop } from "@/lib/guard";
import { logoutAction } from "@/app/login/actions";
import { CopyLink } from "./copy-link";
import { OwnerNav } from "@/components/owner-nav";

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  confirmed: { label: "مؤكد", cls: "bg-wa text-wa-ink" },
  arrived: { label: "في المحل الآن", cls: "bg-brand text-white" },
  done: { label: "انتهى", cls: "bg-[#ECEAE4] text-muted" },
  no_show: { label: "لم يحضر", cls: "bg-amber-soft text-[#7A4113]" },
  cancelled: { label: "ملغى", cls: "bg-[#ECEAE4] text-muted line-through" },
};

const KIND_LABEL: Record<string, string> = {
  confirmation: "تأكيد",
  reminder: "تذكير",
  owner_booking: "حجز جديد (لك)",
  owner_cancel: "إلغاء (لك)",
};

const NEXT_ACTIONS: Record<BookingStatus, { status: BookingStatus; label: string }[]> = {
  confirmed: [
    { status: "arrived", label: "وصل" },
    { status: "no_show", label: "لم يحضر" },
    { status: "cancelled", label: "إلغاء" },
  ],
  arrived: [{ status: "done", label: "انتهى" }],
  done: [],
  no_show: [{ status: "confirmed", label: "تراجع" }],
  cancelled: [{ status: "confirmed", label: "استرجاع" }],
};

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <>
      <Suspense fallback={<div className="p-10 text-center text-muted">جارٍ التحميل…</div>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
      <OwnerNav active="today" />
    </>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const { owner, shop } = await requireShop();
  const { email: emailAdded } = await searchParams;
  await io();

  const today = nowInZone(shop.timezone).date;
  const [bookings, services, monthCount, outbox] = await Promise.all([
    getBookingsForDay(shop.id, today),
    getServices(shop.id),
    countBookingsThisMonth(shop),
    getPendingMessages(shop.id, 5),
  ]);
  const active = bookings.filter((b) => b.status !== "cancelled" && b.status !== "no_show");
  const income = active.reduce((sum, b) => sum + b.total_price, 0);
  const shortest = Math.min(...services.map((s) => s.duration_min), 30);
  const freeSlots = (await getSlots(shop, today, shortest)).filter((s) => s.available).length;
  const link = `${BASE_URL}/${shop.slug}`;

  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-5 pb-28 flex flex-col gap-4">
      <div className="flex justify-between items-start gap-3">
        <div>
          <p className="text-sm text-muted">{formatDateAr(today)}</p>
          <h1 className="text-[22px] font-bold">{shop.name}</h1>
        </div>
        <div className="flex gap-1.5">
          <Link href="/setup/services" className="h-11 px-3 rounded-xl bg-white border border-line text-sm font-semibold grid place-items-center">
            الخدمات والدوام
          </Link>
          <Link href="/account/email" aria-label="البريد الإلكتروني" className="h-11 px-3 rounded-xl bg-white border border-line text-sm font-semibold grid place-items-center">
            بريدي
          </Link>
          <form action={logoutAction}>
            <button type="submit" className="h-11 px-3 rounded-xl text-sm text-muted">خروج</button>
          </form>
        </div>
      </div>

      {!owner.email && (
        <Link href="/account/email" className="rounded-2xl bg-amber-soft text-[#7A4113] p-3 text-sm leading-relaxed">
          <span className="font-semibold">أضف بريدك الإلكتروني</span>: هو طريقة دخولك لحسابك واستعادته، وعليه تصلك إشعارات الحجوزات. اضغط هنا ←
        </Link>
      )}
      {emailAdded && owner.email && (
        <p className="rounded-2xl bg-wa text-wa-ink p-3 text-sm">
          تم ربط بريدك <span dir="ltr">{owner.email}</span>. ستدخل به من الآن.
        </p>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        <Stat label="حجوزات اليوم" value={toArabicDigits(active.length)} highlight />
        <Stat label="الدخل المتوقع" value={formatPrice(income)} />
        <Stat label="أوقات فارغة" value={toArabicDigits(freeSlots)} />
      </div>

      <div className="rounded-2xl bg-white border border-dashed border-[#C9C5BC] p-3 flex items-center gap-2.5">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted">رابط الحجز الخاص بك</p>
          <Link href={`/${shop.slug}`} dir="ltr" className="block truncate text-right font-semibold text-ink">
            {link.replace(/^https?:\/\//, "")}
          </Link>
        </div>
        <CopyLink url={link} />
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-[17px] font-bold">مواعيد اليوم</h2>
        {bookings.length === 0 && (
          <p className="rounded-2xl bg-white border border-line p-4 text-sm text-muted">
            لا توجد حجوزات اليوم بعد. شارك رابطك مع زبائنك.
          </p>
        )}
        {bookings.map((b) => (
          <BookingCard key={b.id} b={b} />
        ))}
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex justify-between items-baseline">
          <h2 className="text-[17px] font-bold">رسائل بانتظار الإرسال</h2>
          <span className="text-xs text-muted">هذا الشهر: {toArabicDigits(monthCount)} حجز</span>
        </div>
        <p className="text-xs text-muted">
          {emailConfig()
            ? "تُرسل تلقائياً على البريد: التأكيد فور الحجز، والتذكير قبل الموعد بساعتين."
            : "تُرسل تلقائياً بعد تفعيل إرسال البريد."}
        </p>
        {outbox.length === 0 ? (
          <p className="text-sm text-muted">لا توجد رسائل.</p>
        ) : (
          outbox.map((m, i) => (
            <div key={i} className="rounded-2xl bg-wa p-3 text-sm flex flex-col gap-1">
              <span className="text-xs font-semibold text-wa-ink" dir="ltr">
                {m.channel === "email" ? m.to_email : `+${m.to_phone}`} · {KIND_LABEL[m.kind] ?? m.kind}
              </span>
              <span className="whitespace-pre-line leading-relaxed">{m.body}</span>
            </div>
          ))
        )}
      </section>
    </main>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 flex flex-col gap-1 ${highlight ? "bg-brand text-white" : "bg-white border border-line"}`}>
      <span className={`text-xs ${highlight ? "opacity-90" : "text-muted"}`}>{label}</span>
      <span className="text-xl font-bold">{value}</span>
    </div>
  );
}

function BookingCard({ b }: { b: BookingRow }) {
  const st = STATUS[b.status];
  return (
    <div className="flex gap-3 items-stretch">
      <div className="w-14 shrink-0 pt-3 text-center text-sm font-bold">{formatMinutes(b.start_min)}</div>
      <div
        className={`flex-1 rounded-2xl p-3 flex flex-col gap-2 ${
          b.status === "arrived" ? "bg-white border-2 border-brand" : "bg-white border border-line"
        }`}
      >
        <div className="flex justify-between items-start gap-2">
          <div className="flex flex-col">
            <span className="font-semibold">{b.customer_name}</span>
            <span className="text-xs text-muted">{b.services}</span>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${st.cls}`}>{st.label}</span>
        </div>
        {NEXT_ACTIONS[b.status].length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {NEXT_ACTIONS[b.status].map((a) => (
              <form key={a.status} action={setStatusAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="status" value={a.status} />
                <button type="submit" className="h-11 px-3.5 rounded-xl bg-sand border border-line text-sm font-semibold">
                  {a.label}
                </button>
              </form>
            ))}
            <a
              href={`https://wa.me/${b.customer_phone}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`مراسلة ${b.customer_name} على واتساب`}
              className="h-11 px-3.5 rounded-xl bg-wa text-wa-ink text-sm font-semibold grid place-items-center"
            >
              واتساب
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
