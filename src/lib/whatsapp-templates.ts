// The WhatsApp message templates and the rules for sending them. Pure code with
// no imports, so the tests can load it directly.
//
// WhatsApp only lets a business start a conversation with a template that Meta
// has approved. Each template below must be created in WhatsApp Manager with the
// same name, language (Arabic, "ar"), category Utility, and exactly this text.

export type MessageKind = "confirmation" | "reminder";

type Template = { name: string; text: string };

export const TEMPLATES: Record<MessageKind, Template> = {
  confirmation: {
    name: process.env.WHATSAPP_TEMPLATE_CONFIRMATION || "mawidi_booking_confirmation",
    // {{1}} customer name, {{2}} shop name, {{3}} day and time, {{4}} booking link
    text: "أهلاً {{1}}، تم تأكيد حجزك في {{2}} يوم {{3}}.\nللإلغاء أو التعديل: {{4}}\nنتشرف بزيارتك.",
  },
  reminder: {
    name: process.env.WHATSAPP_TEMPLATE_REMINDER || "mawidi_booking_reminder",
    // {{1}} shop name, {{2}} time, {{3}} booking link
    text: "تذكير: موعدك في {{1}} اليوم الساعة {{2}}. نراك قريباً!\nإذا لن تستطيع الحضور: {{3}}\nشكراً لك.",
  },
};

export function isMessageKind(kind: string): kind is MessageKind {
  return kind === "confirmation" || kind === "reminder";
}

/** What fills a booking message's template. */
export type BookingParams = {
  customerName: string;
  shopName: string;
  when: string; // e.g. "الأحد ٢٠ ديسمبر الساعة ٥:٠٠ م"
  time: string; // e.g. "٥:٠٠ م"
  link: string;
};

/** The template's variables, in order: {{1}}, {{2}}, … */
export function templateParams(kind: MessageKind, p: BookingParams): string[] {
  return kind === "confirmation" ? [p.customerName, p.shopName, p.when, p.link] : [p.shopName, p.time, p.link];
}

/** The text the customer will read: the template with its variables filled in. */
export function renderTemplate(kind: MessageKind, params: string[]): string {
  return TEMPLATES[kind].text.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? "");
}

/** WhatsApp rejects a variable with a newline, a tab or more than four spaces in a row. */
export function cleanParam(value: string): string {
  return value.replace(/[\n\r\t]+/g, " ").replace(/ {2,}/g, " ").trim();
}

export type Decision = { send: true } | { send: false; reason: string };

/**
 * Whether a due message should still go out. A message about an appointment
 * that was cancelled, or that has already started, is skipped: it would only
 * confuse the customer (for example after the sender was down for a while).
 */
export function decide(
  booking: { status: string; startsAt: Date } | null,
  now: Date,
): Decision {
  if (!booking) return { send: false, reason: "booking_missing" };
  if (booking.status === "cancelled" || booking.status === "no_show") return { send: false, reason: `booking_${booking.status}` };
  if (now.getTime() >= booking.startsAt.getTime()) return { send: false, reason: "too_late" };
  return { send: true };
}

export const MAX_ATTEMPTS = 5;

/** Minutes to wait before trying a failed message again: 1, 4, 9, 16. */
export function retryDelayMinutes(attempts: number): number {
  return Math.max(1, attempts) ** 2;
}
