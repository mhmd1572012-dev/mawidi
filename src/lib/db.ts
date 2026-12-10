// SQLite through Node's built-in driver: zero dependencies for local development.
// For production, swap this file for a hosted Postgres; the rest of the app only
// talks to the functions in repo.ts.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { nowInZone } from "./format";

const DB_PATH = process.env.MAWIDI_DB ?? path.join(process.cwd(), "data", "mawidi.db");

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS shops (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'barber',
  district TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  owner_phone TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Riyadh',
  plan TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_min INTEGER NOT NULL,
  price INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hours (
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL,           -- 0 = Sunday … 6 = Saturday
  is_open INTEGER NOT NULL DEFAULT 1,
  open_min INTEGER NOT NULL,
  close_min INTEGER NOT NULL,
  PRIMARY KEY (shop_id, weekday)
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (shop_id, phone)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  date TEXT NOT NULL,                 -- YYYY-MM-DD in the shop's time zone
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  total_price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | arrived | done | no_show | cancelled
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS bookings_by_day ON bookings (shop_id, date);

CREATE TABLE IF NOT EXISTS booking_services (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  service_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  duration_min INTEGER NOT NULL,
  price INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS owners (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- One-time login codes, stored hashed.
CREATE TABLE IF NOT EXISTS login_codes (
  phone TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- WhatsApp outbox: every message the app would send. A worker delivers them
-- once the WhatsApp Business API is connected.
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  to_phone TEXT NOT NULL,
  kind TEXT NOT NULL,                 -- confirmation | reminder | thanks
  body TEXT NOT NULL,
  send_at TEXT NOT NULL,
  sent_at TEXT
);
`;

function migrate(db: DatabaseSync) {
  const cols = db.prepare("PRAGMA table_info(shops)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "owner_id")) {
    db.exec("ALTER TABLE shops ADD COLUMN owner_id INTEGER REFERENCES owners(id)");
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS shops_by_owner ON shops (owner_id)");
}

function seedDemo(db: DatabaseSync) {
  const exists = db.prepare("SELECT 1 FROM shops WHERE slug = ?").get("salon-ahmed");
  if (exists) return;

  // The demo shop belongs to a demo owner, who can sign in with this number.
  const owner = db
    .prepare("INSERT INTO owners (phone) VALUES (?) ON CONFLICT (phone) DO UPDATE SET phone = phone RETURNING id")
    .get("966500000000") as { id: number };

  const shop = db
    .prepare(
      "INSERT INTO shops (owner_id, slug, name, category, district, address, owner_phone) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
    )
    .get(owner.id, "salon-ahmed", "صالون أحمد للحلاقة", "barber", "حي النخيل", "حي النخيل، شارع الملك فهد", "966500000000") as {
    id: number;
  };

  const services: [string, number, number][] = [
    ["قص شعر", 30, 40],
    ["تهذيب اللحية", 20, 25],
    ["قص + لحية", 45, 55],
    ["قص شعر أطفال", 20, 30],
    ["تنظيف بشرة", 40, 70],
  ];
  const addService = db.prepare(
    "INSERT INTO services (shop_id, name, duration_min, price, sort) VALUES (?, ?, ?, ?, ?)",
  );
  services.forEach(([name, dur, price], i) => addService.run(shop.id, name, dur, price, i));

  // Saturday–Thursday 3 pm – 11 pm, Friday closed.
  const addHours = db.prepare(
    "INSERT INTO hours (shop_id, weekday, is_open, open_min, close_min) VALUES (?, ?, ?, ?, ?)",
  );
  for (let wd = 0; wd < 7; wd++) addHours.run(shop.id, wd, wd === 5 ? 0 : 1, 15 * 60, 23 * 60);

  // A few demo bookings today so the dashboard is not empty.
  const today = nowInZone("Asia/Riyadh").date;
  const demo: [string, string, number, number][] = [
    ["خالد العتيبي", "966511111111", 2, 16 * 60],
    ["سعد الحربي", "966522222222", 0, 17 * 60],
    ["فهد القحطاني", "966533333333", 1, 18 * 60 + 30],
  ];
  const addCustomer = db.prepare(
    "INSERT INTO customers (shop_id, name, phone) VALUES (?, ?, ?) RETURNING id",
  );
  const svcRows = db.prepare("SELECT * FROM services WHERE shop_id = ? ORDER BY sort").all(shop.id) as {
    id: number;
    name: string;
    duration_min: number;
    price: number;
  }[];
  demo.forEach(([name, phone, svcIndex, start], i) => {
    const c = addCustomer.get(shop.id, name, phone) as { id: number };
    const s = svcRows[svcIndex];
    const b = db
      .prepare(
        "INSERT INTO bookings (code, shop_id, customer_id, date, start_min, end_min, total_price) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
      )
      .get(`DEMO${i + 1}`, shop.id, c.id, today, start, start + s.duration_min, s.price) as { id: number };
    db.prepare(
      "INSERT INTO booking_services (booking_id, service_id, name, duration_min, price) VALUES (?, ?, ?, ?, ?)",
    ).run(b.id, s.id, s.name, s.duration_min, s.price);
  });
}

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(SCHEMA);
  migrate(db);
  seedDemo(db);
  return db;
}

// Reuse one connection across hot reloads in development.
const globalForDb = globalThis as unknown as { mawidiDb?: DatabaseSync };
export const db: DatabaseSync = globalForDb.mawidiDb ?? (globalForDb.mawidiDb = open());

/** Run fn inside a write transaction. */
export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
