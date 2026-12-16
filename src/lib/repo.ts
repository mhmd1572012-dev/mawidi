// Data access for the app. Server-only: it imports the database.
import { db, transaction, type Sql } from "./db";
import { computeSlots, type Interval, type Slot } from "./slots";
import { addDays, nowInZone, weekdayOf } from "./format";
import { queueBookingMessages, queueOwnerCancelEmail } from "./notify";

export type Shop = {
  id: number;
  slug: string;
  name: string;
  category: string;
  district: string;
  address: string;
  timezone: string;
  plan: string;
};

export type Service = { id: number; name: string; duration_min: number; price: number };

export type BookingStatus = "confirmed" | "arrived" | "done" | "no_show" | "cancelled";

export type BookingRow = {
  id: number;
  code: string;
  date: string;
  start_min: number;
  end_min: number;
  total_price: number;
  status: BookingStatus;
  customer_name: string;
  customer_phone: string;
  services: string; // comma separated names
};

/** How far ahead customers can book, and the minimum notice for same-day bookings. */
export const BOOKING_WINDOW_DAYS = 14;
const SAME_DAY_NOTICE_MIN = 30;

const SHOP_COLUMNS = "id, slug, name, category, district, address, timezone, plan";

export async function getShopBySlug(slug: string): Promise<Shop | null> {
  return (await db.get<Shop>(`SELECT ${SHOP_COLUMNS} FROM shops WHERE slug = ?`, [slug])) ?? null;
}

export async function getServices(shopId: number, q: Sql = db): Promise<Service[]> {
  return q.all<Service>("SELECT id, name, duration_min, price FROM services WHERE shop_id = ? AND active = 1 ORDER BY sort, id", [shopId]);
}

type HoursRow = { weekday: number; is_open: number; open_min: number; close_min: number };

async function getHoursRows(shopId: number, q: Sql = db): Promise<HoursRow[]> {
  return q.all<HoursRow>("SELECT weekday, is_open, open_min, close_min FROM hours WHERE shop_id = ? ORDER BY weekday", [shopId]);
}

/** Opening hours on a date, from the shop's weekly rows (null when closed). */
function openingOn(rows: HoursRow[], date: string): Interval | null {
  const row = rows.find((r) => r.weekday === weekdayOf(date));
  if (!row || !row.is_open) return null;
  return { start: row.open_min, end: row.close_min };
}

async function getBusy(shopId: number, date: string, q: Sql = db): Promise<Interval[]> {
  const rows = await q.all<{ start_min: number; end_min: number }>(
    "SELECT start_min, end_min FROM bookings WHERE shop_id = ? AND date = ? AND status != 'cancelled'",
    [shopId, date],
  );
  return rows.map((b) => ({ start: b.start_min, end: b.end_min }));
}

/** Dates a customer can pick, with whether the shop is open that day. */
export async function getBookableDays(shop: Shop): Promise<{ date: string; open: boolean }[]> {
  const today = nowInZone(shop.timezone).date;
  const hours = await getHoursRows(shop.id);
  return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => {
    const date = addDays(today, i);
    return { date, open: openingOn(hours, date) !== null };
  });
}

/** How far ahead the owner can add appointments by hand. */
export const OWNER_WINDOW_DAYS = 90;

/**
 * Start times for a service of `duration` minutes. Customers need notice for
 * same-day bookings; the owner can also fill the current half hour (a walk-in).
 */
export async function getSlots(
  shop: Shop,
  date: string,
  duration: number,
  opts: { byOwner?: boolean; q?: Sql } = {},
): Promise<Slot[]> {
  const now = nowInZone(shop.timezone);
  const window = opts.byOwner ? OWNER_WINDOW_DAYS : BOOKING_WINDOW_DAYS;
  if (date < now.date || date > addDays(now.date, window - 1)) return [];
  const notice = opts.byOwner ? -29 : SAME_DAY_NOTICE_MIN;
  const [hours, busy] = await Promise.all([getHoursRows(shop.id, opts.q), getBusy(shop.id, date, opts.q)]);
  return computeSlots({
    open: openingOn(hours, date),
    busy,
    duration,
    notBefore: date === now.date ? now.minute + notice : 0,
  });
}

export async function getOpeningFor(shopId: number, date: string): Promise<Interval | null> {
  return openingOn(await getHoursRows(shopId), date);
}

/** Opening hours for several dates with one query (the calendar's week strip). */
export async function getOpeningForDates(shopId: number, dates: string[]): Promise<Record<string, Interval | null>> {
  const hours = await getHoursRows(shopId);
  return Object.fromEntries(dates.map((d) => [d, openingOn(hours, d)]));
}

function newCode(): string {
  // Short, unambiguous, hard to guess: used in the customer's manage link.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export type CreateBookingInput = {
  shop: Shop;
  serviceIds: number[];
  date: string;
  start: number;
  customerName: string;
  customerPhone: string; // already normalised
  customerEmail?: string | null; // already normalised
  byOwner?: boolean; // added by hand from the calendar
  notify?: boolean; // queue the customer's confirmation and reminder (default true)
};

export type CreateBookingResult = { ok: true; code: string } | { ok: false; error: "slot_taken" | "invalid" };

export async function createBooking(input: CreateBookingInput): Promise<CreateBookingResult> {
  const { shop } = input;
  const all = await getServices(shop.id);
  const chosen = all.filter((s) => input.serviceIds.includes(s.id));
  if (chosen.length === 0 || chosen.length !== new Set(input.serviceIds).size) return { ok: false, error: "invalid" };
  const duration = chosen.reduce((sum, s) => sum + s.duration_min, 0);
  const total = chosen.reduce((sum, s) => sum + s.price, 0);

  return transaction(async (tx) => {
    // Lock the shop so two bookings for it are checked one after the other,
    // then re-check the time: two customers cannot take the same slot.
    await tx.run("SELECT id FROM shops WHERE id = ? FOR UPDATE", [shop.id]);
    const slots = await getSlots(shop, input.date, duration, { byOwner: input.byOwner, q: tx });
    const slot = slots.find((s) => s.start === input.start);
    if (!slot) return { ok: false, error: "invalid" } as const;
    if (!slot.available) return { ok: false, error: "slot_taken" } as const;

    const customer = (await tx.get<{ id: number }>(
      `INSERT INTO customers (shop_id, name, phone, email) VALUES (?, ?, ?, ?)
       ON CONFLICT (shop_id, phone) DO UPDATE SET name = excluded.name, email = COALESCE(excluded.email, customers.email)
       RETURNING id`,
      [shop.id, input.customerName, input.customerPhone, input.customerEmail ?? null],
    ))!;

    const code = newCode();
    const booking = (await tx.get<{ id: number }>(
      "INSERT INTO bookings (code, shop_id, customer_id, date, start_min, end_min, total_price) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
      [code, shop.id, customer.id, input.date, input.start, input.start + duration, total],
    ))!;

    for (const s of chosen) {
      await tx.run("INSERT INTO booking_services (booking_id, service_id, name, duration_min, price) VALUES (?, ?, ?, ?, ?)", [
        booking.id, s.id, s.name, s.duration_min, s.price,
      ]);
    }

    await queueBookingMessages(tx, {
      shop,
      bookingId: booking.id,
      code,
      phone: input.customerPhone,
      email: input.customerEmail ?? null,
      customerName: input.customerName,
      date: input.date,
      start: input.start,
      end: input.start + duration,
      notifyCustomer: input.notify !== false,
      notifyOwner: !input.byOwner,
    });
    return { ok: true, code } as const;
  });
}

const BOOKING_SELECT = `
  SELECT b.id, b.code, b.date, b.start_min, b.end_min, b.total_price, b.status,
         c.name AS customer_name, c.phone AS customer_phone,
         (SELECT string_agg(name, '، ') FROM booking_services WHERE booking_id = b.id) AS services
  FROM bookings b JOIN customers c ON c.id = b.customer_id`;

export async function getBookingByCode(shopId: number, code: string): Promise<BookingRow | null> {
  return (await db.get<BookingRow>(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.code = ?`, [shopId, code])) ?? null;
}

export async function getBookingsForDay(shopId: number, date: string): Promise<BookingRow[]> {
  return db.all<BookingRow>(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.date = ? ORDER BY b.start_min`, [shopId, date]);
}

export async function setBookingStatus(shopId: number, bookingId: number, status: BookingStatus): Promise<void> {
  await transaction(async (tx) => {
    const changed = await tx.run("UPDATE bookings SET status = ? WHERE id = ? AND shop_id = ?", [status, bookingId, shopId]);
    if (changed > 0 && (status === "cancelled" || status === "no_show")) {
      await tx.run("DELETE FROM messages WHERE booking_id = ? AND status = 'pending' AND kind = 'reminder'", [bookingId]);
    }
  });
}

export async function cancelBookingByCustomer(shopId: number, code: string): Promise<boolean> {
  return transaction(async (tx) => {
    const booking = await tx.get<{ id: number }>(
      "UPDATE bookings SET status = 'cancelled' WHERE shop_id = ? AND code = ? AND status = 'confirmed' RETURNING id",
      [shopId, code],
    );
    if (!booking) return false;
    await tx.run("DELETE FROM messages WHERE booking_id = ? AND status = 'pending' AND kind = 'reminder'", [booking.id]);
    await queueOwnerCancelEmail(tx, shopId, booking.id);
    return true;
  });
}

export async function countBookingsThisMonth(shop: Shop): Promise<number> {
  const month = nowInZone(shop.timezone).date.slice(0, 7);
  const row = await db.get<{ n: number }>(
    "SELECT count(*)::int AS n FROM bookings WHERE shop_id = ? AND substr(date, 1, 7) = ? AND status != 'cancelled'",
    [shop.id, month],
  );
  return row?.n ?? 0;
}

export async function getPendingMessages(shopId: number, limit = 10) {
  return db.all<{ channel: string; to_phone: string; to_email: string | null; kind: string; body: string; send_at: string }>(
    "SELECT channel, to_phone, to_email, kind, body, send_at FROM messages WHERE shop_id = ? AND status = 'pending' ORDER BY id DESC LIMIT ?",
    [shopId, limit],
  );
}

// ---------- Owners and shop setup ----------

export async function getShopByOwner(ownerId: number): Promise<Shop | null> {
  return (await db.get<Shop>(`SELECT ${SHOP_COLUMNS} FROM shops WHERE owner_id = ?`, [ownerId])) ?? null;
}

const RESERVED_SLUGS = new Set([
  "dashboard", "login", "logout", "setup", "account", "calendar", "customers", "signup", "api", "admin", "b", "app", "www",
  "pricing", "help", "support", "terms", "privacy", "about", "_next", "static",
]);

export const SLUG_RULE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;

export type SlugCheck = "ok" | "invalid" | "taken";

export async function checkSlug(slug: string, exceptShopId?: number): Promise<SlugCheck> {
  if (!SLUG_RULE.test(slug) || slug.includes("--") || RESERVED_SLUGS.has(slug)) return "invalid";
  const row = await db.get<{ id: number }>("SELECT id FROM shops WHERE slug = ?", [slug]);
  return row && row.id !== exceptShopId ? "taken" : "ok";
}

export type ShopInfo = { name: string; category: string; district: string; slug: string };

/** Create the owner's shop, or update it when they come back to step 1. */
export async function saveShopInfo(ownerId: number, ownerPhone: string, info: ShopInfo): Promise<Shop> {
  const shop = await db.get<Shop>(
    `INSERT INTO shops (owner_id, owner_phone, name, category, district, address, slug) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (owner_id) DO UPDATE SET name = excluded.name, category = excluded.category,
       district = excluded.district, address = excluded.address, slug = excluded.slug
     RETURNING ${SHOP_COLUMNS}`,
    [ownerId, ownerPhone, info.name, info.category, info.district, info.district, info.slug],
  );
  return shop!;
}

export type ServiceDraft = { name: string; duration_min: number; price: number };

export async function replaceServices(shopId: number, services: ServiceDraft[]): Promise<void> {
  await transaction(async (tx) => {
    // Keep old rows for past bookings' history, just hide them.
    await tx.run("UPDATE services SET active = 0 WHERE shop_id = ?", [shopId]);
    for (const [i, s] of services.entries()) {
      await tx.run("INSERT INTO services (shop_id, name, duration_min, price, sort) VALUES (?, ?, ?, ?, ?)", [
        shopId, s.name, s.duration_min, s.price, i,
      ]);
    }
  });
}

export type HoursDraft = { openMin: number; closeMin: number; openDays: number[] };

export async function setWeeklyHours(shopId: number, h: HoursDraft): Promise<void> {
  await transaction(async (tx) => {
    for (let wd = 0; wd < 7; wd++) {
      await tx.run(
        `INSERT INTO hours (shop_id, weekday, is_open, open_min, close_min) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (shop_id, weekday) DO UPDATE SET is_open = excluded.is_open, open_min = excluded.open_min, close_min = excluded.close_min`,
        [shopId, wd, h.openDays.includes(wd) ? 1 : 0, h.openMin, h.closeMin],
      );
    }
  });
}

export async function getWeeklyHours(shopId: number): Promise<HoursDraft | null> {
  const rows = await getHoursRows(shopId);
  if (rows.length === 0) return null;
  return {
    openMin: rows[0].open_min,
    closeMin: rows[0].close_min,
    openDays: rows.filter((r) => r.is_open).map((r) => r.weekday),
  };
}

// ---------- Calendar and customers ----------

/** Non-cancelled bookings per date, for the week strip. */
export async function countBookingsByDate(shopId: number, from: string, to: string): Promise<Record<string, number>> {
  const rows = await db.all<{ date: string; n: number }>(
    "SELECT date, count(*)::int AS n FROM bookings WHERE shop_id = ? AND date BETWEEN ? AND ? AND status != 'cancelled' GROUP BY date",
    [shopId, from, to],
  );
  return Object.fromEntries(rows.map((r) => [r.date, r.n]));
}

export type CustomerFilter = "all" | "regular" | "away";

export type CustomerRow = {
  id: number;
  name: string;
  phone: string;
  visits: number; // arrived/done, or confirmed on a past day
  no_shows: number;
  last_visit: string | null; // YYYY-MM-DD of the latest past visit
  next_visit: string | null; // upcoming booking date
  spent: number;
};

/** A customer with this many visits is a regular. */
export const REGULAR_VISITS = 3;
/** No visit for this many days, and nothing booked: worth winning back. */
export const AWAY_DAYS = 30;

export async function getCustomers(shop: Shop, filter: CustomerFilter, query: string): Promise<CustomerRow[]> {
  const today = nowInZone(shop.timezone).date;
  // A visit has happened once the customer arrived, or a confirmed booking's day has passed.
  const visited = "(b.status IN ('arrived','done') OR (b.status = 'confirmed' AND b.date < ?))";
  const rows = await db.all<CustomerRow>(
    `SELECT id, name, phone, visits, no_shows, last_visit, next_visit, spent FROM (
       SELECT c.id, c.name, c.phone, c.created_at,
         count(CASE WHEN ${visited} THEN 1 END)::int AS visits,
         count(CASE WHEN b.status = 'no_show' THEN 1 END)::int AS no_shows,
         max(CASE WHEN ${visited} THEN b.date END) AS last_visit,
         min(CASE WHEN b.status = 'confirmed' AND b.date >= ? THEN b.date END) AS next_visit,
         coalesce(sum(CASE WHEN ${visited} THEN b.total_price END), 0)::int AS spent
       FROM customers c LEFT JOIN bookings b ON b.customer_id = c.id
       WHERE c.shop_id = ?
       GROUP BY c.id
     ) t
     ORDER BY coalesce(last_visit, next_visit, created_at) DESC, id DESC`,
    [today, today, today, today, shop.id],
  );
  const awayBefore = addDays(today, -AWAY_DAYS);
  const q = query.trim();
  // Phone search ignores Arabic digits, spaces and a leading 0 (numbers are stored as 9665…).
  const digits = q.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").replace(/^0+/, "");
  return rows.filter((r) => {
    if (q && !r.name.includes(q) && !(digits.length >= 3 && r.phone.includes(digits))) return false;
    if (filter === "regular") return r.visits >= REGULAR_VISITS;
    if (filter === "away") return !r.next_visit && r.last_visit !== null && r.last_visit < awayBefore;
    return true;
  });
}
