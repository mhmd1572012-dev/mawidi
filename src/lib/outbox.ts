// Sends the messages that are due, by email and WhatsApp. Runs on a schedule (every 15
// minutes, see vercel.json) and right after each booking, so a confirmation
// goes out at once. Safe to run several times at the same moment: each run
// claims its rows with SKIP LOCKED, so no message is sent twice by two runs.
import { db, type Sql } from "./db";
import { bookingEmailParams, bookingParams, zonedToUtc } from "./notify";
import { emailConfig, EmailError, sendEmail, type EmailConfig, type EmailMessage } from "./email";
import { bookingEmail, decideEmail, isEmailKind } from "./email-templates";
import { sendTemplate, whatsAppConfig, WhatsAppError, type WhatsAppConfig } from "./whatsapp";
import { decide, isMessageKind, MAX_ATTEMPTS, retryDelayMinutes, TEMPLATES, templateParams } from "./whatsapp-templates";

/** How long a run holds a claimed row before another run may take it over. */
const CLAIM_MINUTES = 5;

export type DeliveryReport = {
  configured: boolean;
  sent: number;
  skipped: number;
  retrying: number;
  failed: number;
  stoppedBy?: string; // a setup error that stopped the run
};

type Claimed = { id: number; booking_id: number | null; to_phone: string; to_email: string | null; kind: string; attempts: number };

type BookingContext = {
  status: string;
  code: string;
  date: string;
  start_min: number;
  customer_name: string;
  customer_phone: string;
  services: string | null;
  shop_name: string;
  slug: string;
  timezone: string;
};

const iso = (d: Date) => d.toISOString();
const plusMinutes = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);

/** Take up to `limit` due messages of one channel for this run. */
async function claim(q: Sql, channel: "whatsapp" | "email", now: Date, limit: number): Promise<Claimed[]> {
  return q.all<Claimed>(
    `UPDATE messages SET attempts = attempts + 1, next_try_at = ?
     WHERE id IN (
       SELECT id FROM messages
       WHERE status = 'pending' AND channel = ? AND send_at <= ? AND (next_try_at IS NULL OR next_try_at <= ?)
       ORDER BY send_at LIMIT ?
       FOR UPDATE SKIP LOCKED)
     RETURNING id, booking_id, to_phone, to_email, kind, attempts`,
    [iso(plusMinutes(now, CLAIM_MINUTES)), channel, iso(now), iso(now), limit],
  );
}

async function bookingFor(q: Sql, bookingId: number | null): Promise<BookingContext | null> {
  if (bookingId === null) return null;
  return (
    (await q.get<BookingContext>(
      `SELECT b.status, b.code, b.date, b.start_min, c.name AS customer_name, c.phone AS customer_phone,
         (SELECT string_agg(name, '، ') FROM booking_services WHERE booking_id = b.id) AS services,
         s.name AS shop_name, s.slug, s.timezone
       FROM bookings b JOIN customers c ON c.id = b.customer_id JOIN shops s ON s.id = b.shop_id
       WHERE b.id = ?`,
      [bookingId],
    )) ?? null
  );
}

export type Sender = (cfg: WhatsAppConfig, msg: { to: string; template: string; params: string[] }) => Promise<string>;

export async function deliverDueMessages(
  opts: { limit?: number; now?: Date; config?: WhatsAppConfig | null; send?: Sender; q?: Sql } = {},
): Promise<DeliveryReport> {
  const cfg = opts.config === undefined ? whatsAppConfig() : opts.config;
  const report: DeliveryReport = { configured: cfg !== null, sent: 0, skipped: 0, retrying: 0, failed: 0 };
  if (!cfg) return report; // not connected yet: messages wait in the outbox

  const q = opts.q ?? db;
  const send = opts.send ?? sendTemplate;
  const now = opts.now ?? new Date();
  const rows = await claim(q, "whatsapp", now, opts.limit ?? 50);

  for (const [i, m] of rows.entries()) {
    const booking = await bookingFor(q, m.booking_id);
    const decision = isMessageKind(m.kind)
      ? decide(booking && { status: booking.status, startsAt: zonedToUtc(booking.date, booking.start_min, booking.timezone) }, now)
      : ({ send: false, reason: `unknown_kind_${m.kind}` } as const);

    if (!decision.send || !booking || !isMessageKind(m.kind)) {
      await q.run("UPDATE messages SET status = 'skipped', last_error = ?, next_try_at = NULL WHERE id = ?", [
        decision.send ? "booking_missing" : decision.reason,
        m.id,
      ]);
      report.skipped++;
      continue;
    }

    const params = templateParams(
      m.kind,
      bookingParams({
        shop: { slug: booking.slug, name: booking.shop_name },
        code: booking.code,
        customerName: booking.customer_name,
        date: booking.date,
        start: booking.start_min,
      }),
    );

    try {
      const wamid = await send(cfg, { to: m.to_phone, template: TEMPLATES[m.kind].name, params });
      await q.run(
        "UPDATE messages SET status = 'sent', sent_at = ?, provider_id = ?, last_error = NULL, next_try_at = NULL WHERE id = ?",
        [iso(new Date()), wamid, m.id],
      );
      report.sent++;
    } catch (err) {
      const e = err instanceof WhatsAppError ? err : new WhatsAppError(String((err as Error)?.message ?? err), true);
      if (e.fatal) {
        // Give back this row and the ones not reached yet, without spending their
        // attempts, and wait for the setup to be fixed.
        const ids = rows.slice(i).map((r) => r.id);
        await q.run(
          `UPDATE messages SET attempts = attempts - 1, next_try_at = ?, last_error = ? WHERE id = ANY(?::int[])`,
          [iso(plusMinutes(now, 15)), e.message.slice(0, 500), ids],
        );
        report.stoppedBy = e.message;
        console.error(`[whatsapp] stopped: ${e.message}`);
        return report;
      }
      if (e.retryable && m.attempts < MAX_ATTEMPTS) {
        await q.run("UPDATE messages SET next_try_at = ?, last_error = ? WHERE id = ?", [
          iso(plusMinutes(now, retryDelayMinutes(m.attempts))),
          e.message.slice(0, 500),
          m.id,
        ]);
        report.retrying++;
      } else {
        await q.run("UPDATE messages SET status = 'failed', next_try_at = NULL, last_error = ? WHERE id = ?", [
          e.message.slice(0, 500),
          m.id,
        ]);
        report.failed++;
        console.error(`[whatsapp] message ${m.id} failed: ${e.message}`);
      }
    }
  }
  return report;
}

export type EmailSender = (cfg: EmailConfig, msg: EmailMessage) => Promise<string>;

/** Send the due emails. Same rules as WhatsApp: retries, and a setup error stops the run. */
export async function deliverDueEmails(
  opts: { limit?: number; now?: Date; config?: EmailConfig | null; send?: EmailSender; q?: Sql } = {},
): Promise<DeliveryReport> {
  const cfg = opts.config === undefined ? emailConfig() : opts.config;
  const report: DeliveryReport = { configured: cfg !== null, sent: 0, skipped: 0, retrying: 0, failed: 0 };
  if (!cfg) return report; // not set up yet: emails wait in the outbox

  const q = opts.q ?? db;
  const send = opts.send ?? sendEmail;
  const now = opts.now ?? new Date();
  const rows = await claim(q, "email", now, opts.limit ?? 50);

  for (const [i, m] of rows.entries()) {
    const booking = await bookingFor(q, m.booking_id);
    const decision = !isEmailKind(m.kind)
      ? ({ send: false, reason: `unknown_kind_${m.kind}` } as const)
      : !m.to_email
        ? ({ send: false, reason: "no_email" } as const)
        : decideEmail(m.kind, booking && { status: booking.status, startsAt: zonedToUtc(booking.date, booking.start_min, booking.timezone) }, now);

    if (!decision.send || !booking || !isEmailKind(m.kind) || !m.to_email) {
      await q.run("UPDATE messages SET status = 'skipped', last_error = ?, next_try_at = NULL WHERE id = ?", [
        decision.send ? "booking_missing" : decision.reason,
        m.id,
      ]);
      report.skipped++;
      continue;
    }

    const msg = bookingEmail(
      m.kind,
      m.to_email,
      bookingEmailParams({
        shop: { slug: booking.slug, name: booking.shop_name },
        code: booking.code,
        customerName: booking.customer_name,
        customerPhone: booking.customer_phone,
        date: booking.date,
        start: booking.start_min,
        services: booking.services ?? "",
      }),
    );

    try {
      const id = await send(cfg, msg);
      await q.run(
        "UPDATE messages SET status = 'sent', sent_at = ?, provider_id = ?, last_error = NULL, next_try_at = NULL WHERE id = ?",
        [iso(new Date()), id, m.id],
      );
      report.sent++;
    } catch (err) {
      const e = err instanceof EmailError ? err : new EmailError(String((err as Error)?.message ?? err), true);
      if (e.fatal) {
        const ids = rows.slice(i).map((r) => r.id);
        await q.run(
          `UPDATE messages SET attempts = attempts - 1, next_try_at = ?, last_error = ? WHERE id = ANY(?::int[])`,
          [iso(plusMinutes(now, 15)), e.message.slice(0, 500), ids],
        );
        report.stoppedBy = e.message;
        console.error(`[email] stopped: ${e.message}`);
        return report;
      }
      if (e.retryable && m.attempts < MAX_ATTEMPTS) {
        await q.run("UPDATE messages SET next_try_at = ?, last_error = ? WHERE id = ?", [
          iso(plusMinutes(now, retryDelayMinutes(m.attempts))),
          e.message.slice(0, 500),
          m.id,
        ]);
        report.retrying++;
      } else {
        await q.run("UPDATE messages SET status = 'failed', next_try_at = NULL, last_error = ? WHERE id = ?", [
          e.message.slice(0, 500),
          m.id,
        ]);
        report.failed++;
        console.error(`[email] message ${m.id} failed: ${e.message}`);
      }
    }
  }
  return report;
}

/** Send what is due on every channel that is set up. */
export async function deliverAll(opts: { limit?: number } = {}): Promise<{ email: DeliveryReport; whatsapp: DeliveryReport }> {
  const email = await deliverDueEmails(opts);
  const whatsapp = await deliverDueMessages(opts);
  return { email, whatsapp };
}
