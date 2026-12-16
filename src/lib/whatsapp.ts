// WhatsApp Cloud API (Meta): sends approved template messages.
// https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  apiUrl: string; // e.g. https://graph.facebook.com/v26.0
  language: string;
};

/** The sender's settings, or null while WhatsApp is not connected (messages then wait in the outbox). */
export function whatsAppConfig(env: Record<string, string | undefined> = process.env): WhatsAppConfig | null {
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return null;
  const base = (env.WHATSAPP_API_URL?.trim() || "https://graph.facebook.com").replace(/\/+$/, "");
  const version = env.WHATSAPP_API_VERSION?.trim() || "v26.0";
  return { token, phoneNumberId, apiUrl: `${base}/${version}`, language: env.WHATSAPP_TEMPLATE_LANG?.trim() || "ar" };
}

/**
 * A failed send. `retryable`: try the same message again later (rate limit, outage).
 * `fatal`: the setup is wrong (bad token, unknown phone number id), so stop the
 * whole run without spending the messages' attempts.
 */
export class WhatsAppError extends Error {
  readonly retryable: boolean;
  readonly fatal: boolean;
  constructor(message: string, retryable: boolean, fatal = false) {
    super(message);
    this.name = "WhatsAppError";
    this.retryable = retryable;
    this.fatal = fatal;
  }
}

// Graph API error codes worth retrying: throttling and temporary failures.
const RETRYABLE_CODES = new Set([1, 2, 4, 17, 80007, 130429, 131000, 131016, 131048, 131056]);
// The setup is wrong (token, account, phone number id, or a template that is
// missing or does not match): every message would fail the same way.
const FATAL_CODES = new Set([0, 3, 10, 33, 190, 200, 131005, 131031, 132000, 132001, 132007, 132012, 132015, 132016]);

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number; error_data?: { details?: string } } };

export function classifyError(status: number, body: GraphError): WhatsAppError {
  const e = body.error ?? {};
  const code = e.code;
  const text = `WhatsApp ${status}${code !== undefined ? ` (${code})` : ""}: ${e.error_data?.details || e.message || "unknown error"}`;
  if (status === 401 || (code !== undefined && FATAL_CODES.has(code))) return new WhatsAppError(text, true, true);
  if (status === 429 || status >= 500 || (code !== undefined && RETRYABLE_CODES.has(code))) return new WhatsAppError(text, true);
  return new WhatsAppError(text, false);
}

/** A template component other than the body, e.g. the copy-code button of an authentication template:
 *  `{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }` */
export type TemplateComponent = { type: string; sub_type?: string; index?: string; parameters: { type: "text"; text: string }[] };

export type TemplateMessage = { to: string; template: string; params: string[]; components?: TemplateComponent[] };

/** Send one template message. Returns WhatsApp's message id (wamid). */
export async function sendTemplate(cfg: WhatsAppConfig, msg: TemplateMessage): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${cfg.apiUrl}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: msg.to,
        type: "template",
        template: {
          name: msg.template,
          language: { code: cfg.language },
          components: [
            ...(msg.params.length ? [{ type: "body", parameters: msg.params.map((text) => ({ type: "text", text })) }] : []),
            ...(msg.components ?? []),
          ],
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new WhatsAppError(`WhatsApp unreachable: ${(err as Error).message}`, true);
  }
  const body = (await res.json().catch(() => ({}))) as GraphError & { messages?: { id?: string }[] };
  if (!res.ok) throw classifyError(res.status, body);
  const id = body.messages?.[0]?.id;
  if (!id) throw new WhatsAppError("WhatsApp accepted the request but returned no message id", true);
  return id;
}
