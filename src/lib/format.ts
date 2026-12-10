// Pure helpers for Arabic display and dates. No server-only imports here,
// so both server and client components can use them.

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toArabicDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}

export function formatPrice(price: number): string {
  return `${toArabicDigits(price)} ر.س`;
}

/** 1050 -> "٥:٣٠ م" */
export function formatMinutes(min: number): string {
  const h24 = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h24 < 12 ? "ص" : "م";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${toArabicDigits(h12)}:${toArabicDigits(String(m).padStart(2, "0"))} ${suffix}`;
}

export function formatDuration(min: number): string {
  if (min < 60) return `${toArabicDigits(min)} دقيقة`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  const hours = h === 1 ? "ساعة" : h === 2 ? "ساعتان" : `${toArabicDigits(h)} ساعات`;
  return m ? `${hours} و${toArabicDigits(m)} دقيقة` : hours;
}

export const WEEKDAYS_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** Parse "YYYY-MM-DD" as a calendar date (UTC midnight, so weekday math never shifts). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISODate(d);
}

export function weekdayOf(iso: string): number {
  return parseISODate(iso).getUTCDay();
}

/** "الخميس ١٠ ديسمبر" */
export function formatDateAr(iso: string): string {
  const d = parseISODate(iso);
  return `${WEEKDAYS_AR[d.getUTCDay()]} ${toArabicDigits(d.getUTCDate())} ${MONTHS_AR[d.getUTCMonth()]}`;
}

/** Today's date and current minute-of-day in the shop's time zone. */
export function nowInZone(timeZone: string, now = new Date()): { date: string; minute: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minute: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/**
 * Normalise a phone number to international digits (no plus sign).
 * Saudi local numbers (05XXXXXXXX / 5XXXXXXXX) get the 966 prefix.
 * Returns null when it does not look like a phone number.
 */
export function normalizePhone(raw: string): string | null {
  const western = raw.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  let digits = western.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^05\d{8}$/.test(digits)) digits = "966" + digits.slice(1);
  else if (/^5\d{8}$/.test(digits)) digits = "966" + digits;
  if (digits.length < 9 || digits.length > 15) return null;
  return digits;
}

/** The Saturday that starts the week containing `iso`. */
export function startOfWeek(iso: string): string {
  return addDays(iso, -((weekdayOf(iso) + 1) % 7));
}

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidISODate(v: unknown): v is string {
  return typeof v === "string" && ISO_DATE.test(v) && toISODate(parseISODate(v)) === v;
}
