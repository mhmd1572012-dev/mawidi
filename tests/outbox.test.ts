// The WhatsApp sender against a real (embedded, in-memory) Postgres database.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { WhatsAppError, type WhatsAppConfig } from "../src/lib/whatsapp.ts";

process.env.MAWIDI_PGLITE = "memory";
// WhatsApp messages are only queued once WhatsApp is connected.
process.env.WHATSAPP_TOKEN = "t";
process.env.WHATSAPP_PHONE_NUMBER_ID = "1";
process.env.NEXT_PUBLIC_BASE_URL = "https://mawidi.test";

const { db } = await import("../src/lib/db.ts");
const repo = await import("../src/lib/repo.ts");
const { deliverDueMessages } = await import("../src/lib/outbox.ts");
const { zonedToUtc } = await import("../src/lib/notify.ts");
const { addDays, nowInZone } = await import("../src/lib/format.ts");

const cfg: WhatsAppConfig = { token: "t", phoneNumberId: "1", apiUrl: "https://example.test/v26.0", language: "ar" };
type Sent = { to: string; template: string; params: string[] };

let shop: NonNullable<Awaited<ReturnType<typeof repo.getShopBySlug>>>;
let serviceId: number;

before(async () => {
  shop = (await repo.getShopBySlug("salon-ahmed"))!;
  serviceId = (await repo.getServices(shop.id))[0].id;
});

/** Book the first free slot at least two days ahead, so its reminder is not due yet. */
async function book(phone: string) {
  const today = nowInZone(shop.timezone).date;
  for (let d = 2; d < 10; d++) {
    const date = addDays(today, d);
    const slot = (await repo.getSlots(shop, date, 30)).find((s) => s.available);
    if (!slot) continue;
    const r = await repo.createBooking({ shop, serviceIds: [serviceId], date, start: slot.start, customerName: "سعد", customerPhone: phone });
    assert.ok(r.ok);
    const b = (await repo.getBookingByCode(shop.id, r.code))!;
    return { ...b, startsAt: zonedToUtc(date, slot.start, shop.timezone) };
  }
  throw new Error("no free slot");
}

const messagesFor = (bookingId: number) =>
  db.all<{ kind: string; status: string; attempts: number; provider_id: string | null; last_error: string | null }>(
    "SELECT kind, status, attempts, provider_id, last_error FROM messages WHERE booking_id = ? ORDER BY id",
    [bookingId],
  );

test("nothing is sent while WhatsApp is not connected", async () => {
  const b = await book("966511000001");
  const r = await deliverDueMessages({ config: null });
  assert.equal(r.configured, false);
  assert.deepEqual((await messagesFor(b.id)).map((m) => m.status), ["pending", "pending"]);
  await db.run("DELETE FROM messages"); // keep the next tests independent
});

test("the confirmation goes now and the reminder two hours before", async () => {
  const b = await book("966511000002");
  const sent: Sent[] = [];
  const send = async (_: WhatsAppConfig, m: Sent) => (sent.push(m), `wamid.${sent.length}`);

  const first = await deliverDueMessages({ config: cfg, send });
  assert.equal(first.sent, 1);
  assert.equal(sent[0].template, "mawidi_booking_confirmation");
  assert.equal(sent[0].to, "966511000002");
  assert.equal(sent[0].params[0], "سعد");
  assert.equal(sent[0].params[1], shop.name);
  assert.equal(sent[0].params[3], `https://mawidi.test/salon-ahmed/b/${b.code}`);

  // Not yet: 2 h 5 min before the appointment.
  const early = new Date(b.startsAt.getTime() - 125 * 60_000);
  assert.equal((await deliverDueMessages({ config: cfg, send, now: early })).sent, 0);

  const due = new Date(b.startsAt.getTime() - 119 * 60_000);
  const second = await deliverDueMessages({ config: cfg, send, now: due });
  assert.equal(second.sent, 1);
  assert.equal(sent[1].template, "mawidi_booking_reminder");
  assert.deepEqual(sent[1].params.slice(0, 1), [shop.name]);

  const rows = await messagesFor(b.id);
  assert.deepEqual(rows.map((m) => [m.kind, m.status, m.provider_id]), [
    ["confirmation", "sent", "wamid.1"],
    ["reminder", "sent", "wamid.2"],
  ]);
  // Sent messages are never sent again.
  assert.equal((await deliverDueMessages({ config: cfg, send, now: due })).sent, 0);
});

test("a cancelled booking gets no confirmation and no reminder", async () => {
  const b = await book("966511000003");
  assert.ok(await repo.cancelBookingByCustomer(shop.id, b.code));
  const sent: Sent[] = [];
  const r = await deliverDueMessages({ config: cfg, send: async (_, m) => (sent.push(m), "x") });
  assert.equal(sent.length, 0);
  assert.equal(r.skipped, 1);
  assert.deepEqual((await messagesFor(b.id)).map((m) => [m.kind, m.status, m.last_error]), [
    ["confirmation", "skipped", "booking_cancelled"],
  ]);
});

test("a reminder for an appointment that already started is skipped", async () => {
  const b = await book("966511000004");
  await deliverDueMessages({ config: cfg, send: async () => "x" }); // the confirmation
  const late = new Date(b.startsAt.getTime() + 60_000);
  const r = await deliverDueMessages({ config: cfg, send: async () => "x", now: late });
  assert.equal(r.skipped, 1);
  assert.equal((await messagesFor(b.id))[1].last_error, "too_late");
});

test("a temporary failure is retried later, then sent", async () => {
  const b = await book("966511000005");
  const now = new Date();
  const fail = await deliverDueMessages({
    config: cfg,
    now,
    send: async () => {
      throw new WhatsAppError("rate limit", true);
    },
  });
  assert.equal(fail.retrying, 1);
  // Held back until the retry time (1 minute after the first attempt).
  assert.equal((await deliverDueMessages({ config: cfg, now, send: async () => "x" })).sent, 0);
  const later = new Date(now.getTime() + 2 * 60_000);
  assert.equal((await deliverDueMessages({ config: cfg, now: later, send: async () => "wamid.ok" })).sent, 1);
  const [confirmation] = await messagesFor(b.id);
  assert.equal(confirmation.status, "sent");
  assert.equal(confirmation.attempts, 2);
});

test("a permanent failure marks the message failed", async () => {
  const b = await book("966511000006");
  const r = await deliverDueMessages({
    config: cfg,
    send: async () => {
      throw new WhatsAppError("not a WhatsApp number", false);
    },
  });
  assert.equal(r.failed, 1);
  const [confirmation] = await messagesFor(b.id);
  assert.equal(confirmation.status, "failed");
  assert.match(confirmation.last_error ?? "", /not a WhatsApp number/);
});

test("a setup error stops the run without using up attempts", async () => {
  const a = await book("966511000007");
  const b = await book("966511000008");
  const now = new Date();
  let calls = 0;
  const r = await deliverDueMessages({
    config: cfg,
    now,
    send: async () => {
      calls++;
      throw new WhatsAppError("token expired", true, true);
    },
  });
  assert.equal(calls, 1);
  assert.match(r.stoppedBy ?? "", /token expired/);
  for (const id of [a.id, b.id]) {
    const [confirmation] = await messagesFor(id);
    assert.equal(confirmation.status, "pending");
    assert.equal(confirmation.attempts, 0);
  }
  // Once the setup is fixed, both go out.
  const later = new Date(now.getTime() + 16 * 60_000);
  assert.equal((await deliverDueMessages({ config: cfg, now: later, send: async () => "x" })).sent, 2);
});
