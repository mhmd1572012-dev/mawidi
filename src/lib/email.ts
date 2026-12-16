// Email: the main channel for login codes, account recovery and booking messages.
// Two ways to send, chosen by the environment:
//   - Gmail (or any SMTP server): GMAIL_USER + GMAIL_APP_PASSWORD, or SMTP_HOST + SMTP_USER + SMTP_PASS.
//   - Resend (needs a verified domain): RESEND_API_KEY.
// EMAIL_FROM overrides the sender, e.g. `مواعيدي <no-reply@example.com>`.

export type EmailConfig =
  | { kind: "resend"; apiKey: string; from: string; apiUrl: string }
  | { kind: "smtp"; host: string; port: number; secure: boolean; user: string; pass: string; from: string };

export type EmailMessage = { to: string; subject: string; text: string; html: string };

const SENDER_NAME = "مواعيدي";

/** The sender's settings, or null while email is not set up. */
export function emailConfig(env: Record<string, string | undefined> = process.env): EmailConfig | null {
  const from = env.EMAIL_FROM?.trim();
  const resendKey = env.RESEND_API_KEY?.trim();
  if (resendKey) {
    return {
      kind: "resend",
      apiKey: resendKey,
      from: from || `${SENDER_NAME} <onboarding@resend.dev>`,
      apiUrl: (env.RESEND_API_URL?.trim() || "https://api.resend.com").replace(/\/+$/, ""),
    };
  }
  const gmailUser = env.GMAIL_USER?.trim();
  const gmailPass = env.GMAIL_APP_PASSWORD?.replace(/\s+/g, ""); // Google shows it in groups of four
  if (gmailUser && gmailPass) {
    return {
      kind: "smtp",
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: gmailUser,
      pass: gmailPass,
      from: from || `"${SENDER_NAME}" <${gmailUser}>`,
    };
  }
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  if (host && user && pass) {
    const port = Number(env.SMTP_PORT) || 587;
    return { kind: "smtp", host, port, secure: port === 465, user, pass, from: from || `"${SENDER_NAME}" <${user}>` };
  }
  return null;
}

/**
 * A failed send. `retryable`: try the same message again later (rate limit, outage).
 * `fatal`: the setup is wrong (bad password or key), so stop the whole run
 * without spending the messages' attempts.
 */
export class EmailError extends Error {
  readonly retryable: boolean;
  readonly fatal: boolean;
  constructor(message: string, retryable: boolean, fatal = false) {
    super(message);
    this.name = "EmailError";
    this.retryable = retryable;
    this.fatal = fatal;
  }
}

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;

/** A trimmed, lower-case address, or null if it does not look like one. */
export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

/** Send one email. Returns the provider's message id. */
export async function sendEmail(cfg: EmailConfig, msg: EmailMessage): Promise<string> {
  return cfg.kind === "resend" ? sendWithResend(cfg, msg) : sendWithSmtp(cfg, msg);
}

async function sendWithResend(cfg: Extract<EmailConfig, { kind: "resend" }>, msg: EmailMessage): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${cfg.apiUrl}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: cfg.from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new EmailError(`resend: ${(err as Error).message}`, true);
  }
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (res.ok && body.id) return body.id;
  const detail = `resend ${res.status}: ${body.message ?? body.name ?? "error"}`;
  if (res.status === 401 || res.status === 403) throw new EmailError(detail, false, true); // bad key or unverified domain
  if (res.status === 429 || res.status >= 500) throw new EmailError(detail, true);
  throw new EmailError(detail, false);
}

async function sendWithSmtp(cfg: Extract<EmailConfig, { kind: "smtp" }>, msg: EmailMessage): Promise<string> {
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    const info = await transport.sendMail({ from: cfg.from, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html });
    return String(info.messageId ?? "");
  } catch (err) {
    throw smtpError(err);
  }
}

/** Sort an SMTP failure: a bad login stops the run, 4xx and network errors are retried, 5xx is final. */
export function smtpError(err: unknown): EmailError {
  const e = err as { code?: string; responseCode?: number; message?: string };
  const detail = `smtp${e.responseCode ? ` ${e.responseCode}` : ""}: ${e.message ?? String(err)}`.slice(0, 500);
  if (e.code === "EAUTH" || e.responseCode === 535 || e.responseCode === 534) return new EmailError(detail, false, true);
  if (e.responseCode && e.responseCode >= 500) return new EmailError(detail, false);
  return new EmailError(detail, true);
}
