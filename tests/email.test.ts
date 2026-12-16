// Email: settings, templates, owner login codes and booking emails against an
// embedded, in-memory Postgres database.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { emailConfig, EmailError, normalizeEmail, smtpError, type EmailConfig, type EmailMessage } from "../src/lib/email.ts";
import { bookingEmail, decideEmail, loginCodeEmail } from "../src/lib/email-templates.ts";

process.env.MAWIDI_PGLITE = "memory";
process.env.NEXT_PUBLIC_BASE_URL = "https://mawidi.test";

const { db } = await import("../src/lib/db.ts");
const repo = await import("../src/lib/repo.ts");
const auth = await import("../src/lib/email-codes.ts");
const { deliverDueEmails } = await import("../src/lib/outbox.ts");
const { addDays, nowInZone } = await import("../src/lib/format.ts");

const cfg: EmailConfig = { kind: "smtp", host: "smtp.test", port: 465, secure: true, user: "u@test", pass: "p", from: "u@test" };

test("Gmail settings: the app password's spaces are removed and the sender is named", () => {
  const c = emailConfig({ GMAIL_USER: "shop@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" });
  assert.deepEqual(c, {
    kind: "smtp",
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    user: "shop@gmail.com",
    pass: "abcdefghijklmnop",
    from: '"مواعيدي" <shop@gmail.com>',
  });
});

test("Resend wins when its key is set, and nothing is configured without settings", () => {
  assert.equal(emailConfig({ RESEND_API_KEY: "re_1", GMAIL_USER: "a@gmail.com", GMAIL_APP_PASSWORD: "x" })?.kind, "resend");
  assert.equal(emailConfig({ SMTP_HOST: "mail.x", SMTP_USER: "a@x.com", SMTP_PASS: "p" })?.kind, "smtp");
  assert.equal(emailConfig({}), null);
});

test("email addresses are trimmed and lower-cased, and junk is refused", () => {
  assert.equal(normalizeEmail("  Ali@Gmail.COM "), "ali@gmail.com");
  assert.equal(normalizeEmail("ali@gmail"), null);
  assert.equal(normalizeEmail("ali gmail.com"), null);
  assert.equal(normalizeEmail("<a@b.com>"), null);
});

test("SMTP errors: a bad password stops the run, a busy server is retried, a bad address is final", () => {
  assert.equal(smtpError({ code: "EAUTH", responseCode: 535, message: "bad" }).fatal, true);
  assert.equal(smtpError({ code: "ECONNECTION", message: "timeout" }).retryable, true);
  assert.equal(smtpError({ responseCode: 421, message: "busy" }).retryable, true);
  const final = smtpError({ responseCode: 550, message: "no such user" });
  assert.equal(final.retryable || final.fatal, false);
});

test("templates escape what customers type", () => {
  const m = bookingEmail("confirmation", "c@x.com", {
    customerName: "<b>سعد</b>",
    customerPhone: "0511111111",
    shopName: "صالون",
    when: "الأحد",
    services: "قص",
    link: "https://mawidi.test/s/b/X",
    dashboardLink: "https://mawidi.test/calendar",
  });
  assert.ok(!m.html.includes("<b>سعد</b>"));
  assert.ok(m.html.includes("&lt;b&gt;سعد&lt;/b&gt;"));
  assert.ok(m.text.includes("https://mawidi.test/s/b/X"));
  assert.match(loginCodeEmail("o@x.com", "123456", 10).subject, /123456/);
});

test("the owner hears about a cancellation; the customer gets nothing about it", () => {
  const now = new Date("2026-12-20T10:00:00Z");
  const future = new Date("2026-12-21T10:00:00Z");
  assert.deepEqual(decideEmail("owner_cancel", { status: "cancelled", startsAt: future }, now), { send: true });
  assert.equal(decideEmail("reminder", { status: "cancelled", startsAt: future }, now).send, false);
  assert.equal(decideEmail("confirmation", { status: "confirmed", startsAt: now }, now).send, false);
  assert.equal(decideEmail("owner_booking", { status: "confirmed", startsAt: now }, now).send, true);
});

// ---------- Owner login by email ----------

function capture() {
  const sent: EmailMessage[] = [];
  const send = async (_: EmailConfig, m: EmailMessage) => (sent.push(m), `id.${sent.length}`);
  const lastCode = () => sent.at(-1)!.subject.match(/(\d{6})/)![1];
  return { sent, send, lastCode };
}

test("an owner signs in with a code sent to their email, and the same email finds the same account", async () => {
  const mail = capture();
  const r = await auth.requestEmailCode("new@shop.com", { config: cfg, send: mail.send });
  assert.deepEqual(r, { ok: true });
  assert.equal(mail.sent[0].to, "new@shop.com");

  const wrong = mail.lastCode() === "111111" ? "222222" : "111111";
  assert.deepEqual(await auth.verifyEmailCode("new@shop.com", wrong), { ok: false, error: "wrong" });
  const first = await auth.verifyEmailCode("new@shop.com", mail.lastCode());
  assert.ok(first.ok && !first.linked);

  await db.run("DELETE FROM email_codes");
  await auth.requestEmailCode("new@shop.com", { config: cfg, send: mail.send });
  const again = await auth.verifyEmailCode("new@shop.com", mail.lastCode());
  assert.ok(again.ok);
  assert.equal(again.ownerId, first.ownerId);
});

test("a second code within a minute is refused, and a failed send can be retried at once", async () => {
  const mail = capture();
  await auth.requestEmailCode("wait@shop.com", { config: cfg, send: mail.send });
  const soon = await auth.requestEmailCode("wait@shop.com", { config: cfg, send: mail.send });
  assert.equal(!soon.ok && soon.error, "too_soon");

  const failing = async () => {
    throw new EmailError("smtp: down", true);
  };
  assert.deepEqual(await auth.requestEmailCode("down@shop.com", { config: cfg, send: failing }), { ok: false, error: "send_failed" });
  assert.deepEqual(await auth.requestEmailCode("down@shop.com", { config: cfg, send: mail.send }), { ok: true });
});

test("in production without email settings no code is made", async () => {
  const env = process.env as Record<string, string | undefined>;
  const before = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    assert.deepEqual(await auth.requestEmailCode("prod@shop.com", { config: null }), { ok: false, error: "not_configured" });
  } finally {
    env.NODE_ENV = before;
  }
});

test("an owner who signed up by phone adds an email, which then signs them in", async () => {
  const owner = (await db.get<{ id: number }>("SELECT id FROM owners WHERE phone = ?", ["966500000000"]))!;
  const mail = capture();
  await auth.requestEmailCode("ahmed@salon.com", { config: cfg, send: mail.send, linkOwnerId: owner.id });
  const linked = await auth.verifyEmailCode("ahmed@salon.com", mail.lastCode());
  assert.deepEqual(linked, { ok: true, ownerId: owner.id, linked: true });

  await auth.requestEmailCode("ahmed@salon.com", { config: cfg, send: mail.send });
  const login = await auth.verifyEmailCode("ahmed@salon.com", mail.lastCode());
  assert.ok(login.ok);
  assert.equal(login.ownerId, owner.id);
});

test("an email that belongs to another owner cannot be added", async () => {
  const other = (await db.get<{ id: number }>("INSERT INTO owners (phone) VALUES ('966599999999') RETURNING id"))!;
  const mail = capture();
  await db.run("DELETE FROM email_codes");
  await auth.requestEmailCode("new@shop.com", { config: cfg, send: mail.send, linkOwnerId: other.id });
  assert.deepEqual(await auth.verifyEmailCode("new@shop.com", mail.lastCode()), { ok: false, error: "taken" });
});

// ---------- Booking emails ----------

let shop: NonNullable<Awaited<ReturnType<typeof repo.getShopBySlug>>>;
let serviceId: number;

before(async () => {
  shop = (await repo.getShopBySlug("salon-ahmed"))!;
  serviceId = (await repo.getServices(shop.id))[0].id;
});

async function book(phone: string, email: string | null) {
  const today = nowInZone(shop.timezone).date;
  for (let d = 2; d < 10; d++) {
    const date = addDays(today, d);
    const slot = (await repo.getSlots(shop, date, 30)).find((s) => s.available);
    if (!slot) continue;
    const r = await repo.createBooking({
      shop,
      serviceIds: [serviceId],
      date,
      start: slot.start,
      customerName: "سعد",
      customerPhone: phone,
      customerEmail: email,
    });
    assert.ok(r.ok);
    return (await repo.getBookingByCode(shop.id, r.code))!;
  }
  throw new Error("no free slot");
}

const emailsFor = (bookingId: number) =>
  db.all<{ kind: string; status: string; to_email: string }>(
    "SELECT kind, status, to_email FROM messages WHERE booking_id = ? AND channel = 'email' ORDER BY id",
    [bookingId],
  );

test("a booking emails the customer now and before the visit, and tells the owner", async () => {
  // The demo owner added ahmed@salon.com above.
  const b = await book("966512000001", "saad@mail.com");
  assert.deepEqual(
    (await emailsFor(b.id)).map((m) => [m.kind, m.to_email]),
    [["confirmation", "saad@mail.com"], ["reminder", "saad@mail.com"], ["owner_booking", "ahmed@salon.com"]],
  );
  assert.equal((await db.get<{ n: number }>("SELECT count(*)::int AS n FROM messages WHERE channel = 'whatsapp'"))!.n, 0);

  const mail = capture();
  const r = await deliverDueEmails({ config: cfg, send: mail.send });
  assert.equal(r.sent, 2);
  assert.deepEqual(mail.sent.map((m) => m.to).sort(), ["ahmed@salon.com", "saad@mail.com"]);
  assert.match(mail.sent.find((m) => m.to === "saad@mail.com")!.subject, /تم تأكيد حجزك/);
  assert.deepEqual((await emailsFor(b.id)).map((m) => m.status), ["sent", "pending", "sent"]);
});

test("a customer without an email gets no email; the owner still does", async () => {
  const b = await book("966512000002", null);
  assert.deepEqual((await emailsFor(b.id)).map((m) => m.kind), ["owner_booking"]);
});

test("when a customer cancels, the reminder is dropped and the owner is told", async () => {
  const b = await book("966512000003", "fahd@mail.com");
  await deliverDueEmails({ config: cfg, send: capture().send });
  assert.ok(await repo.cancelBookingByCustomer(shop.id, b.code));
  const mail = capture();
  await deliverDueEmails({ config: cfg, send: mail.send });
  assert.deepEqual(mail.sent.map((m) => m.to), ["ahmed@salon.com"]);
  assert.match(mail.sent[0].subject, /أُلغي حجز/);
  assert.deepEqual((await emailsFor(b.id)).map((m) => m.kind), ["confirmation", "owner_booking", "owner_cancel"]);
});

test("a wrong password stops the run without spending attempts", async () => {
  await book("966512000004", "khalid@mail.com");
  const bad = async () => {
    throw new EmailError("smtp 535: bad credentials", false, true);
  };
  const r = await deliverDueEmails({ config: cfg, send: bad });
  assert.equal(r.sent, 0);
  assert.match(r.stoppedBy ?? "", /535/);
  const rows = await db.all<{ attempts: number; status: string }>(
    "SELECT attempts, status FROM messages WHERE channel = 'email' AND status = 'pending' AND send_at <= ?",
    [new Date().toISOString()],
  );
  assert.ok(rows.length > 0);
  assert.ok(rows.every((m) => m.attempts === 0));
});
