// WhatsApp messages. For now they are written to the `messages` outbox table;
// connecting the WhatsApp Business API means adding a worker that sends due rows.
import type { Sql } from "./db";
import { formatDateAr, formatMinutes, nowInZone, parseISODate } from "./format";

export const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
const REMINDER_BEFORE_MIN = 120;

/** Convert a wall-clock time in a time zone to a UTC instant. */
export function zonedToUtc(date: string, minute: number, timeZone: string): Date {
  const guess = new Date(parseISODate(date).getTime() + minute * 60_000);
  const seen = nowInZone(timeZone, guess);
  const seenMs = parseISODate(seen.date).getTime() + seen.minute * 60_000;
  return new Date(guess.getTime() - (seenMs - guess.getTime()));
}

type BookingInfo = {
  shop: { id: number; slug: string; name: string; timezone: string };
  bookingId: number;
  code: string;
  phone: string;
  customerName: string;
  date: string;
  start: number;
  end: number;
};

export async function queueBookingMessages(q: Sql, b: BookingInfo): Promise<void> {
  const manage = `${BASE_URL}/${b.shop.slug}/b/${b.code}`;
  const when = `${formatDateAr(b.date)} الساعة ${formatMinutes(b.start)}`;
  const startUtc = zonedToUtc(b.date, b.start, b.shop.timezone);
  const add = (...values: unknown[]) =>
    q.run("INSERT INTO messages (shop_id, booking_id, to_phone, kind, body, send_at) VALUES (?, ?, ?, ?, ?, ?)", values);

  await add(
    b.shop.id,
    b.bookingId,
    b.phone,
    "confirmation",
    `أهلاً ${b.customerName}، تم تأكيد حجزك في ${b.shop.name} يوم ${when}.\nللإلغاء أو التعديل: ${manage}`,
    new Date().toISOString(),
  );

  const reminderAt = new Date(startUtc.getTime() - REMINDER_BEFORE_MIN * 60_000);
  if (reminderAt.getTime() > Date.now()) {
    await add(
      b.shop.id,
      b.bookingId,
      b.phone,
      "reminder",
      `تذكير: موعدك في ${b.shop.name} اليوم الساعة ${formatMinutes(b.start)}. نراك قريباً!\nإذا لن تستطيع الحضور: ${manage}`,
      reminderAt.toISOString(),
    );
  }
}
