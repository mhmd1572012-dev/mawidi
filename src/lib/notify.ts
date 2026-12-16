// Booking messages, by email and (once connected) WhatsApp. They are written to
// the `messages` outbox table in the booking's transaction; src/lib/outbox.ts
// sends them when they are due.
import type { Sql } from "./db";
import { formatDateAr, formatMinutes, nowInZone, parseISODate } from "./format";
import { cleanParam, renderTemplate, templateParams, type BookingParams } from "./whatsapp-templates";
import { bookingEmail, type BookingEmailParams } from "./email-templates";
import { whatsAppConfig } from "./whatsapp";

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
  email: string | null;
  customerName: string;
  date: string;
  start: number;
  end: number;
  notifyCustomer: boolean; // confirmation and reminder to the customer
  notifyOwner: boolean; // "new booking" email to the owner
};

/** The template values for a booking's WhatsApp messages. The sender rebuilds them at send time. */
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

/** The values for a booking's emails. The sender rebuilds them at send time. */
export function bookingEmailParams(b: {
  shop: { slug: string; name: string };
  code: string;
  customerName: string;
  customerPhone: string;
  date: string;
  start: number;
  services: string;
}): BookingEmailParams {
  const local = b.customerPhone.startsWith("966") ? `0${b.customerPhone.slice(3)}` : b.customerPhone;
  return {
    customerName: b.customerName,
    customerPhone: local,
    shopName: b.shop.name,
    when: `${formatDateAr(b.date)} الساعة ${formatMinutes(b.start)}`,
    services: b.services,
    link: `${BASE_URL}/${b.shop.slug}/b/${b.code}`,
    dashboardLink: `${BASE_URL}/calendar?d=${b.date}`,
  };
}

async function ownerEmail(q: Sql, shopId: number): Promise<string | null> {
  const row = await q.get<{ email: string | null }>(
    "SELECT o.email FROM shops s JOIN owners o ON o.id = s.owner_id WHERE s.id = ?",
    [shopId],
  );
  return row?.email ?? null;
}

async function servicesOf(q: Sql, bookingId: number): Promise<string> {
  const row = await q.get<{ names: string | null }>(
    "SELECT string_agg(name, '، ') AS names FROM booking_services WHERE booking_id = ?",
    [bookingId],
  );
  return row?.names ?? "";
}

type Row = { channel: "whatsapp" | "email"; kind: string; toPhone: string; toEmail: string | null; body: string; sendAt: Date };

async function addRows(q: Sql, shopId: number, bookingId: number, rows: Row[]): Promise<void> {
  for (const r of rows) {
    await q.run(
      "INSERT INTO messages (shop_id, booking_id, channel, to_phone, to_email, kind, body, send_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [shopId, bookingId, r.channel, r.toPhone, r.toEmail, r.kind, r.body, r.sendAt.toISOString()],
    );
  }
}

/**
 * Queue a new booking's messages: the customer's confirmation now and reminder
 * two hours before, by email (and on WhatsApp once it is connected), and the
 * owner's "new booking" email.
 */
export async function queueBookingMessages(q: Sql, b: BookingInfo, opts: { whatsApp?: boolean } = {}): Promise<void> {
  const now = new Date();
  const startUtc = zonedToUtc(b.date, b.start, b.shop.timezone);
  const reminderAt = new Date(startUtc.getTime() - REMINDER_BEFORE_MIN * 60_000);
  const withReminder = reminderAt.getTime() > now.getTime();
  const rows: Row[] = [];

  if (b.notifyCustomer && b.email) {
    const p = bookingEmailParams({ ...b, customerPhone: b.phone, services: await servicesOf(q, b.bookingId) });
    rows.push({ channel: "email", kind: "confirmation", toPhone: b.phone, toEmail: b.email, body: bookingEmail("confirmation", b.email, p).text, sendAt: now });
    if (withReminder) {
      rows.push({ channel: "email", kind: "reminder", toPhone: b.phone, toEmail: b.email, body: bookingEmail("reminder", b.email, p).text, sendAt: reminderAt });
    }
  }

  if (b.notifyCustomer && (opts.whatsApp ?? whatsAppConfig() !== null)) {
    const params = bookingParams(b);
    rows.push({ channel: "whatsapp", kind: "confirmation", toPhone: b.phone, toEmail: null, body: renderTemplate("confirmation", templateParams("confirmation", params)), sendAt: now });
    if (withReminder) {
      rows.push({ channel: "whatsapp", kind: "reminder", toPhone: b.phone, toEmail: null, body: renderTemplate("reminder", templateParams("reminder", params)), sendAt: reminderAt });
    }
  }

  if (b.notifyOwner) {
    const to = await ownerEmail(q, b.shop.id);
    if (to) {
      const p = bookingEmailParams({ ...b, customerPhone: b.phone, services: await servicesOf(q, b.bookingId) });
      rows.push({ channel: "email", kind: "owner_booking", toPhone: "", toEmail: to, body: bookingEmail("owner_booking", to, p).text, sendAt: now });
    }
  }

  await addRows(q, b.shop.id, b.bookingId, rows);
}

/** Tell the owner by email that a customer cancelled. */
export async function queueOwnerCancelEmail(q: Sql, shopId: number, bookingId: number): Promise<void> {
  const to = await ownerEmail(q, shopId);
  if (!to) return;
  await addRows(q, shopId, bookingId, [
    { channel: "email", kind: "owner_cancel", toPhone: "", toEmail: to, body: "ألغى زبون حجزه.", sendAt: new Date() },
  ]);
}
