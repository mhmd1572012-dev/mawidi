import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { OwnerNav } from "@/components/owner-nav";
import { requireShop } from "@/lib/guard";
import {
  addDays,
  formatDateAr,
  formatMinutes,
  isValidISODate,
  nowInZone,
  parseISODate,
  startOfWeek,
  toArabicDigits,
  WEEKDAYS_AR,
} from "@/lib/format";
import { countBookingsByDate, getBookingsForDay, getOpeningForDates, type BookingStatus } from "@/lib/repo";

export const metadata = { title: "التقويم – موعدي" };

const HOUR_PX = 64;
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

const BLOCK: Record<BookingStatus, string> = {
  confirmed: "bg-[#E3EFED] text-[#0B4440]",
  arrived: "bg-brand text-white",
  done: "bg-[#ECEAE4] text-muted",
  no_show: "bg-amber-soft text-[#7A4113] line-through",
  cancelled: "hidden",
};

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <>
      <main className="mx-auto w-full max-w-md min-h-screen px-4 pt-5 pb-28 flex flex-col gap-4">
        <Suspense fallback={<p className="text-muted p-4">جارٍ التحميل…</p>}>
          <Calendar searchParams={searchParams} />
        </Suspense>
      </main>
      <OwnerNav active="calendar" />
    </>
  );
}

async function Calendar({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const { shop } = await requireShop();
  const { d } = await searchParams;
  await io();
  const today = nowInZone(shop.timezone).date;
  const day = isValidISODate(d) ? d : today;
  const weekStart = startOfWeek(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const [counts, openings, allBookings] = await Promise.all([
    countBookingsByDate(shop.id, week[0], week[6]),
    getOpeningForDates(shop.id, [...week, day]),
    getBookingsForDay(shop.id, day),
  ]);

  const opening = openings[day];
  const bookings = allBookings.filter((b) => b.status !== "cancelled");
  // Show the opening hours, stretched to include any booking outside them.
  const startHour = Math.floor(Math.min(opening?.start ?? 9 * 60, ...bookings.map((b) => b.start_min)) / 60);
  const endHour = Math.ceil(Math.max(opening?.end ?? 21 * 60, ...bookings.map((b) => b.end_min)) / 60);
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const monthLabel = `${MONTHS_AR[parseISODate(day).getUTCMonth()]} ${toArabicDigits(parseISODate(day).getUTCFullYear())}`;

  return (
    <>
      <div className="flex justify-between items-center px-1">
        <div>
          <p className="text-sm text-muted">{monthLabel}</p>
          <h1 className="text-[22px] font-bold">التقويم</h1>
        </div>
        <Link href={`/calendar/new?d=${day}`} className="h-11 px-4 rounded-full bg-brand text-white text-sm font-semibold flex items-center gap-1.5">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          موعد
        </Link>
      </div>

      <div className="flex items-center gap-1">
        <Link href={`/calendar?d=${addDays(weekStart, -7)}`} aria-label="الأسبوع السابق" className="size-11 shrink-0 grid place-items-center rounded-full text-muted">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
        </Link>
        <div className="flex-1 grid grid-cols-7 gap-1">
          {week.map((date) => {
            const on = date === day;
            const n = counts[date] ?? 0;
            const closed = openings[date] === null;
            return (
              <Link
                key={date}
                href={`/calendar?d=${date}`}
                aria-current={on ? "date" : undefined}
                className={`h-[72px] rounded-2xl flex flex-col items-center justify-center gap-0.5 ${
                  on ? "bg-brand text-white" : "bg-white text-ink"
                } ${date === today && !on ? "ring-2 ring-brand" : ""}`}
              >
                <span className="text-[11px]">{WEEKDAYS_AR[parseISODate(date).getUTCDay()].replace("ال", "").slice(0, 5)}</span>
                <span className="text-[17px] font-bold">{toArabicDigits(parseISODate(date).getUTCDate())}</span>
                <span className={`text-[10px] ${on ? "opacity-90" : "text-muted"}`}>
                  {closed && n === 0 ? "مغلق" : `${toArabicDigits(n)} حجز`}
                </span>
              </Link>
            );
          })}
        </div>
        <Link href={`/calendar?d=${addDays(weekStart, 7)}`} aria-label="الأسبوع التالي" className="size-11 shrink-0 grid place-items-center rounded-full text-muted">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
      </div>

      <div className="flex justify-between items-baseline px-1">
        <h2 className="font-bold">{formatDateAr(day)}</h2>
        <span className="text-sm text-muted">
          {opening ? `المواعيد: ${toArabicDigits(bookings.length)}` : "يوم إجازة"}
          {day !== today && (
            <>
              {" · "}
              <Link href="/calendar" className="text-brand font-semibold">اليوم</Link>
            </>
          )}
        </span>
      </div>

      <div className="relative mx-1" style={{ height: (hours.length - 1) * HOUR_PX + 16 }}>
        {hours.map((h, i) => (
          <div key={h} className="absolute inset-x-0 flex items-start gap-2" style={{ top: i * HOUR_PX }}>
            <span className="w-11 shrink-0 -mt-2 text-[11px] text-muted">{formatMinutes((h % 24) * 60).replace(":٠٠", "")}</span>
            <span className="flex-1 h-px bg-[#E2DFD8]" />
          </div>
        ))}
        {bookings.map((b) => {
          const top = ((b.start_min - startHour * 60) / 60) * HOUR_PX + 1;
          const height = Math.max(((b.end_min - b.start_min) / 60) * HOUR_PX - 3, 24);
          const short = b.end_min - b.start_min < 40;
          return (
            <div
              key={b.id}
              className={`absolute right-[52px] left-0 rounded-xl px-2.5 py-1 overflow-hidden flex ${short ? "flex-row items-center gap-2" : "flex-col justify-center"} ${BLOCK[b.status]}`}
              style={{ top, height }}
            >
              <span className="text-[13px] font-semibold leading-tight truncate">{b.customer_name}</span>
              <span className="text-[11px] opacity-85 leading-tight truncate">
                {formatMinutes(b.start_min)} · {b.services}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
