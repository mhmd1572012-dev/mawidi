// Data access for the app. Server-only: it imports the database.
import { db, transaction } from "./db";

// node:sqlite returns null-prototype rows; React only serialises plain objects.
const plain = <T,>(row: unknown): T => ({ ...(row as object) }) as T;
const plainAll = <T,>(rows: unknown[]): T[] => rows.map((r) => plain<T>(r));
import { computeSlots, type Interval, type Slot } from "./slots";
import { addDays, nowInZone, weekdayOf } from "./format";
import { queueBookingMessages } from "./notify";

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

export function getShopBySlug(slug: string): Shop | null {
  const row = db.prepare("SELECT * FROM shops WHERE slug = ?").get(slug);
  return row ? plain<Shop>(row) : null;
}

export function getServices(shopId: number): Service[] {
  return plainAll<Service>(
    db.prepare("SELECT id, name, duration_min, price FROM services WHERE shop_id = ? AND active = 1 ORDER BY sort, id").all(shopId),
  );
}

function getOpening(shopId: number, date: string): Interval | null {
  const row = db
    .prepare("SELECT is_open, open_min, close_min FROM hours WHERE shop_id = ? AND weekday = ?")
    .get(shopId, weekdayOf(date)) as { is_open: number; open_min: number; close_min: number } | undefined;
  if (!row || !row.is_open) return null;
  return { start: row.open_min, end: row.close_min };
}

function getBusy(shopId: number, date: string): Interval[] {
  return (
    db
      .prepare("SELECT start_min, end_min FROM bookings WHERE shop_id = ? AND date = ? AND status != 'cancelled'")
      .all(shopId, date) as { start_min: number; end_min: number }[]
  ).map((b) => ({ start: b.start_min, end: b.end_min }));
}

/** Dates a customer can pick, with whether the shop is open that day. */
export function getBookableDays(shop: Shop): { date: string; open: boolean }[] {
  const today = nowInZone(shop.timezone).date;
  return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => {
    const date = addDays(today, i);
    return { date, open: getOpening(shop.id, date) !== null };
  });
}

/** How far ahead the owner can add appointments by hand. */
export const OWNER_WINDOW_DAYS = 90;

/**
 * Start times for a service of `duration` minutes. Customers need notice for
 * same-day bookings; the owner can also fill the current half hour (a walk-in).
 */
export function getSlots(shop: Shop, date: string, duration: number, opts: { byOwner?: boolean } = {}): Slot[] {
  const now = nowInZone(shop.timezone);
  const window = opts.byOwner ? OWNER_WINDOW_DAYS : BOOKING_WINDOW_DAYS;
  if (date < now.date || date > addDays(now.date, window - 1)) return [];
  const notice = opts.byOwner ? -29 : SAME_DAY_NOTICE_MIN;
  return computeSlots({
    open: getOpening(shop.id, date),
    busy: getBusy(shop.id, date),
    duration,
    notBefore: date === now.date ? now.minute + notice : 0,
  });
}

export function getOpeningFor(shopId: number, date: string): Interval | null {
  return getOpening(shopId, date);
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
  byOwner?: boolean; // added by hand from the calendar
  notify?: boolean; // queue WhatsApp confirmation and reminder (default true)
};

export type CreateBookingResult = { ok: true; code: string } | { ok: false; error: "slot_taken" | "invalid" };

export function createBooking(input: CreateBookingInput): CreateBookingResult {
  const { shop } = input;
  const all = getServices(shop.id);
  const chosen = all.filter((s) => input.serviceIds.includes(s.id));
  if (chosen.length === 0 || chosen.length !== new Set(input.serviceIds).size) return { ok: false, error: "invalid" };
  const duration = chosen.reduce((sum, s) => sum + s.duration_min, 0);
  const total = chosen.reduce((sum, s) => sum + s.price, 0);

  return transaction(() => {
    // Re-check inside the transaction so two customers cannot take the same time.
    const slot = getSlots(shop, input.date, duration, { byOwner: input.byOwner }).find((s) => s.start === input.start);
    if (!slot) return { ok: false, error: "invalid" } as const;
    if (!slot.available) return { ok: false, error: "slot_taken" } as const;

    db.prepare(
      "INSERT INTO customers (shop_id, name, phone) VALUES (?, ?, ?) ON CONFLICT (shop_id, phone) DO UPDATE SET name = excluded.name",
    ).run(shop.id, input.customerName, input.customerPhone);
    const customer = db
      .prepare("SELECT id FROM customers WHERE shop_id = ? AND phone = ?")
      .get(shop.id, input.customerPhone) as { id: number };

    const code = newCode();
    const booking = db
      .prepare(
        "INSERT INTO bookings (code, shop_id, customer_id, date, start_min, end_min, total_price) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
      )
      .get(code, shop.id, customer.id, input.date, input.start, input.start + duration, total) as { id: number };

    const addLine = db.prepare(
      "INSERT INTO booking_services (booking_id, service_id, name, duration_min, price) VALUES (?, ?, ?, ?, ?)",
    );
    chosen.forEach((s) => addLine.run(booking.id, s.id, s.name, s.duration_min, s.price));

    if (input.notify !== false) queueBookingMessages({
      shop,
      bookingId: booking.id,
      code,
      phone: input.customerPhone,
      customerName: input.customerName,
      date: input.date,
      start: input.start,
      end: input.start + duration,
    });
    return { ok: true, code } as const;
  });
}

const BOOKING_SELECT = `
  SELECT b.id, b.code, b.date, b.start_min, b.end_min, b.total_price, b.status,
         c.name AS customer_name, c.phone AS customer_phone,
         (SELECT group_concat(name, '، ') FROM booking_services WHERE booking_id = b.id) AS services
  FROM bookings b JOIN customers c ON c.id = b.customer_id`;

export function getBookingByCode(shopId: number, code: string): BookingRow | null {
  const row = db.prepare(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.code = ?`).get(shopId, code);
  return row ? plain<BookingRow>(row) : null;
}

export function getBookingsForDay(shopId: number, date: string): BookingRow[] {
  return plainAll<BookingRow>(
    db.prepare(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.date = ? ORDER BY b.start_min`).all(shopId, date),
  );
}

export function setBookingStatus(shopId: number, bookingId: number, status: BookingStatus): void {
  const res = db.prepare("UPDATE bookings SET status = ? WHERE id = ? AND shop_id = ?").run(status, bookingId, shopId);
  if (res.changes > 0 && (status === "cancelled" || status === "no_show")) {
    db.prepare("DELETE FROM messages WHERE booking_id = ? AND sent_at IS NULL AND kind = 'reminder'").run(bookingId);
  }
}

export function cancelBookingByCustomer(shopId: number, code: string): boolean {
  const res = db
    .prepare("UPDATE bookings SET status = 'cancelled' WHERE shop_id = ? AND code = ? AND status = 'confirmed'")
    .run(shopId, code);
  if (res.changes > 0) {
    db.prepare(
      "DELETE FROM messages WHERE sent_at IS NULL AND kind = 'reminder' AND booking_id = (SELECT id FROM bookings WHERE code = ?)",
    ).run(code);
  }
  return res.changes > 0;
}

export function countBookingsThisMonth(shop: Shop): number {
  const month = nowInZone(shop.timezone).date.slice(0, 7);
  const row = db
    .prepare("SELECT count(*) AS n FROM bookings WHERE shop_id = ? AND substr(date, 1, 7) = ? AND status != 'cancelled'")
    .get(shop.id, month) as { n: number };
  return row.n;
}

export function getPendingMessages(shopId: number, limit = 10) {
  return plainAll<{ to_phone: string; kind: string; body: string; send_at: string }>(
    db.prepare("SELECT to_phone, kind, body, send_at FROM messages WHERE shop_id = ? AND sent_at IS NULL ORDER BY id DESC LIMIT ?").all(shopId, limit),
  );
}

// ---------- Owners and shop setup ----------

export function getShopByOwner(ownerId: number): Shop | null {
  const row = db.prepare("SELECT * FROM shops WHERE owner_id = ?").get(ownerId);
  return row ? plain<Shop>(row) : null;
}

const RESERVED_SLUGS = new Set([
  "dashboard", "login", "logout", "setup", "signup", "api", "admin", "b", "app", "www",
  "pricing", "help", "support", "terms", "privacy", "about", "_next", "static",
]);

export const SLUG_RULE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;

export type SlugCheck = "ok" | "invalid" | "taken";

export function checkSlug(slug: string, exceptShopId?: number): SlugCheck {
  if (!SLUG_RULE.test(slug) || slug.includes("--") || RESERVED_SLUGS.has(slug)) return "invalid";
  const row = db.prepare("SELECT id FROM shops WHERE slug = ?").get(slug) as { id: number } | undefined;
  return row && row.id !== exceptShopId ? "taken" : "ok";
}

export type ShopInfo = { name: string; category: string; district: string; slug: string };

/** Create the owner's shop, or update it when they come back to step 1. */
export function saveShopInfo(ownerId: number, ownerPhone: string, info: ShopInfo): Shop {
  const existing = getShopByOwner(ownerId);
  if (existing) {
    db.prepare("UPDATE shops SET name = ?, category = ?, district = ?, address = ?, slug = ? WHERE id = ?").run(
      info.name, info.category, info.district, info.district, info.slug, existing.id,
    );
  } else {
    db.prepare(
      "INSERT INTO shops (owner_id, owner_phone, name, category, district, address, slug) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(ownerId, ownerPhone, info.name, info.category, info.district, info.district, info.slug);
  }
  return getShopByOwner(ownerId)!;
}

export type ServiceDraft = { name: string; duration_min: number; price: number };

export function replaceServices(shopId: number, services: ServiceDraft[]): void {
  transaction(() => {
    // Keep old rows for past bookings' history, just hide them.
    db.prepare("UPDATE services SET active = 0 WHERE shop_id = ?").run(shopId);
    const add = db.prepare("INSERT INTO services (shop_id, name, duration_min, price, sort) VALUES (?, ?, ?, ?, ?)");
    services.forEach((s, i) => add.run(shopId, s.name, s.duration_min, s.price, i));
  });
}

export type HoursDraft = { openMin: number; closeMin: number; openDays: number[] };

export function setWeeklyHours(shopId: number, h: HoursDraft): void {
  transaction(() => {
    const up = db.prepare(
      `INSERT INTO hours (shop_id, weekday, is_open, open_min, close_min) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (shop_id, weekday) DO UPDATE SET is_open = excluded.is_open, open_min = excluded.open_min, close_min = excluded.close_min`,
    );
    for (let wd = 0; wd < 7; wd++) up.run(shopId, wd, h.openDays.includes(wd) ? 1 : 0, h.openMin, h.closeMin);
  });
}

export function getWeeklyHours(shopId: number): HoursDraft | null {
  const rows = plainAll<{ weekday: number; is_open: number; open_min: number; close_min: number }>(
    db.prepare("SELECT weekday, is_open, open_min, close_min FROM hours WHERE shop_id = ? ORDER BY weekday").all(shopId),
  );
  if (rows.length === 0) return null;
  return {
    openMin: rows[0].open_min,
    closeMin: rows[0].close_min,
    openDays: rows.filter((r) => r.is_open).map((r) => r.weekday),
  };
}

// ---------- Calendar and customers ----------

/** Non-cancelled bookings per date, for the week strip. */
export function countBookingsByDate(shopId: number, from: string, to: string): Record<string, number> {
  const rows = db
    .prepare(
      "SELECT date, count(*) AS n FROM bookings WHERE shop_id = ? AND date BETWEEN ? AND ? AND status != 'cancelled' GROUP BY date",
    )
    .all(shopId, from, to) as { date: string; n: number }[];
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

export function getCustomers(shop: Shop, filter: CustomerFilter, query: string): CustomerRow[] {
  const today = nowInZone(shop.timezone).date;
  const rows = plainAll<CustomerRow>(
    db
      .prepare(
        `SELECT c.id, c.name, c.phone,
           count(CASE WHEN (b.status IN ('arrived','done') OR (b.status = 'confirmed' AND b.date < ?)) THEN 1 END) AS visits,
           count(CASE WHEN b.status = 'no_show' THEN 1 END) AS no_shows,
           max(CASE WHEN (b.status IN ('arrived','done') OR (b.status = 'confirmed' AND b.date < ?)) THEN b.date END) AS last_visit,
           min(CASE WHEN b.status = 'confirmed' AND b.date >= ? THEN b.date END) AS next_visit,
           coalesce(sum(CASE WHEN (b.status IN ('arrived','done') OR (b.status = 'confirmed' AND b.date < ?)) THEN b.total_price END), 0) AS spent
         FROM customers c LEFT JOIN bookings b ON b.customer_id = c.id
         WHERE c.shop_id = ?
         GROUP BY c.id
         ORDER BY coalesce(last_visit, next_visit, c.created_at) DESC`,
      )
      .all(today, today, today, today, shop.id),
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
