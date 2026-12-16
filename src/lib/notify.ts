// WhatsApp messages. They are written to the `messages` outbox table in the
// booking's transaction; src/lib/outbox.ts sends them when they are due.
import type { Sql } from "./db";
import { formatDateAr, formatMinutes, nowInZone, parseISODate } from "./format";
import { cleanParam, renderTemplate, templateParams, type BookingParams } from "./whatsapp-templates";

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

/** The template values for a booking's messages. The sender rebuilds them at send time. */
export function bookingParams(b: {
  shop: { slug: string; name: string };
  code: string;
  customerName: string;
  date: string;
  start: number;
}): BookingParams {
  return {
    customerName: cleanParam(b.customerName),
    shopName: cleanParam(b.shop.name),
    when: `${formatDateAr(b.date)} الساعة ${formatMinutes(b.start)}`,
    time: formatMinutes(b.start),
    link: `${BASE_URL}/${b.shop.slug}/b/${b.code}`,
  };
}

export async function queueBookingMessages(q: Sql, b: BookingInfo): Promise<void> {
  const params = bookingParams(b);
  const startUtc = zonedToUtc(b.date, b.start, b.shop.timezone);
  const add = (...values: unknown[]) =>
    q.run("INSERT INTO messages (shop_id, booking_id, to_phone, kind, body, send_at) VALUES (?, ?, ?, ?, ?, ?)", values);

  await add(
    b.shop.id,
    b.bookingId,
    b.phone,
    "confirmation",
    renderTemplate("confirmation", templateParams("confirmation", params)),
    new Date().toISOString(),
  );

  const reminderAt = new Date(startUtc.getTime() - REMINDER_BEFORE_MIN * 60_000);
  if (reminderAt.getTime() > Date.now()) {
    await add(
      b.shop.id,
      b.bookingId,
      b.phone,
      "reminder",
      renderTemplate("reminder", templateParams("reminder", params)),
      reminderAt.toISOString(),
    );
  }
}
