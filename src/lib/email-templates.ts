// The emails mawidi sends. Pure code with no imports, so the tests can load it directly.
import type { EmailMessage } from "./email";

export type EmailKind = "confirmation" | "reminder" | "owner_booking" | "owner_cancel";

export function isEmailKind(kind: string): kind is EmailKind {
  return kind === "confirmation" || kind === "reminder" || kind === "owner_booking" || kind === "owner_cancel";
}

/** What fills a booking email. */
export type BookingEmailParams = {
  customerName: string;
  customerPhone: string;
  shopName: string;
  when: string; // e.g. "الأحد ٢٠ ديسمبر الساعة ٥:٠٠ م"
  services: string;
  link: string; // the customer's booking page
  dashboardLink: string; // the owner's calendar
};

const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A plain, right-to-left email: a title, lines of text, and an optional button. */
function layout(title: string, lines: string[], button?: { label: string; href: string }): { text: string; html: string } {
  const text = [title, "", ...lines, ...(button ? ["", `${button.label}: ${button.href}`] : []), "", "مواعيدي"].join("\n");
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#F6F4EF;font-family:Tahoma,Arial,sans-serif;color:#1F2420">
<div style="max-width:480px;margin:0 auto;padding:24px 16px" dir="rtl">
<div style="background:#fff;border-radius:16px;padding:24px;border:1px solid #E7E3DA;text-align:right">
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>
${lines.map((l) => `<p style="font-size:15px;line-height:1.8;margin:0 0 8px">${escapeHtml(l)}</p>`).join("\n")}
${button ? `<p style="margin:20px 0 0"><a href="${escapeHtml(button.href)}" style="display:inline-block;background:#1E5B4F;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:bold">${escapeHtml(button.label)}</a></p>` : ""}
</div>
<p style="font-size:12px;color:#6B6F69;text-align:center;margin:16px 0 0">مواعيدي</p>
</div></body></html>`;
  return { text, html };
}

export function loginCodeEmail(to: string, code: string, ttlMinutes: number): EmailMessage {
  const body = layout("رمز الدخول إلى مواعيدي", [
    `رمزك هو: ${code}`,
    `صالح لمدة ${ttlMinutes} دقائق. لا تشاركه مع أحد.`,
    "إذا لم تطلب هذا الرمز فتجاهل هذه الرسالة.",
  ]);
  return { to, subject: `رمز الدخول إلى مواعيدي: ${code}`, ...body };
}

export function bookingEmail(kind: EmailKind, to: string, p: BookingEmailParams): EmailMessage {
  switch (kind) {
    case "confirmation":
      return {
        to,
        subject: `تم تأكيد حجزك في ${p.shopName}`,
        ...layout(`أهلاً ${p.customerName}، تم تأكيد حجزك`, [`المحل: ${p.shopName}`, `الموعد: ${p.when}`, `الخدمات: ${p.services}`, "نتشرف بزيارتك."], {
          label: "عرض الحجز أو إلغاؤه",
          href: p.link,
        }),
      };
    case "reminder":
      return {
        to,
        subject: `تذكير بموعدك في ${p.shopName}`,
        ...layout(`تذكير: موعدك اليوم في ${p.shopName}`, [`الموعد: ${p.when}`, `الخدمات: ${p.services}`, "نراك قريباً!"], {
          label: "إذا لن تستطيع الحضور",
          href: p.link,
        }),
      };
    case "owner_booking":
      return {
        to,
        subject: `حجز جديد: ${p.customerName}، ${p.when}`,
        ...layout("وصلك حجز جديد", [`الزبون: ${p.customerName}`, `الجوال: ${p.customerPhone}`, `الموعد: ${p.when}`, `الخدمات: ${p.services}`], {
          label: "افتح التقويم",
          href: p.dashboardLink,
        }),
      };
    case "owner_cancel":
      return {
        to,
        subject: `أُلغي حجز: ${p.customerName}، ${p.when}`,
        ...layout("ألغى زبون حجزه", [`الزبون: ${p.customerName}`, `الجوال: ${p.customerPhone}`, `الموعد: ${p.when}`, `الخدمات: ${p.services}`], {
          label: "افتح التقويم",
          href: p.dashboardLink,
        }),
      };
  }
}

export type EmailDecision = { send: true } | { send: false; reason: string };

/**
 * Whether a due email should still go out. Customer messages about an
 * appointment that was cancelled or has started are skipped; the owner's
 * cancellation notice goes out whatever the status.
 */
export function decideEmail(kind: EmailKind, booking: { status: string; startsAt: Date } | null, now: Date): EmailDecision {
  if (!booking) return { send: false, reason: "booking_missing" };
  if (kind === "owner_cancel") return { send: true };
  if (booking.status === "cancelled" || booking.status === "no_show") return { send: false, reason: `booking_${booking.status}` };
  if (kind !== "owner_booking" && now.getTime() >= booking.startsAt.getTime()) return { send: false, reason: "too_late" };
  return { send: true };
}
