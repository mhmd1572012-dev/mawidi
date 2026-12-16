// Sends login codes through the WhatsApp Cloud API (Meta), using an approved
// "authentication" message template with a copy-code button.
//
// Required environment (server only, never NEXT_PUBLIC_):
//   WHATSAPP_TOKEN            permanent System User access token
//   WHATSAPP_PHONE_NUMBER_ID  the sender's Phone number ID from WhatsApp Manager
// Optional:
//   WHATSAPP_OTP_TEMPLATE     template name (default "mawidi_login_code")
//   WHATSAPP_TEMPLATE_LANG         template language code (default "ar")
//   WHATSAPP_API_VERSION      Graph API version (default "v26.0")

type Env = Record<string, string | undefined>;

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  template: string;
  lang: string;
  apiVersion: string;
};

export function whatsAppConfig(env: Env = process.env): WhatsAppConfig | null {
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return null;
  return {
    token,
    phoneNumberId,
    template: env.WHATSAPP_OTP_TEMPLATE?.trim() || "mawidi_login_code",
    lang: env.WHATSAPP_TEMPLATE_LANG?.trim() || "ar",
    apiVersion: env.WHATSAPP_API_VERSION?.trim() || "v26.0",
  };
}

/** The request body for an authentication template: the code goes in the body and in the copy-code button. */
export function loginCodeMessage(cfg: WhatsAppConfig, phone: string, code: string) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phone,
    type: "template",
    template: {
      name: cfg.template,
      language: { code: cfg.lang },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
      ],
    },
  };
}

/**
 * Send the code. Returns true when WhatsApp accepted the message.
 * Never logs the code or the token.
 */
export async function sendLoginCodeWhatsApp(
  cfg: WhatsAppConfig,
  phone: string,
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const res = await fetchImpl(`https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(loginCodeMessage(cfg, phone, code)),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return true;
    const detail = await res.text().catch(() => "");
    console.error(`[whatsapp] login code not sent: HTTP ${res.status} ${detail.slice(0, 300)}`);
    return false;
  } catch (err) {
    console.error(`[whatsapp] login code not sent: ${(err as Error).name}`);
    return false;
  }
}
