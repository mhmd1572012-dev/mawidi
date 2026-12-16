// Sends an owner's login code on WhatsApp with an approved "authentication"
// template (category Authentication, copy-code button). The code fills both the
// template body and the button.
import { sendTemplate, whatsAppConfig, type TemplateMessage } from "./whatsapp";

export const LOGIN_TEMPLATE = process.env.WHATSAPP_OTP_TEMPLATE?.trim() || "mawidi_login_code";

export function loginCodeMessage(phone: string, code: string): TemplateMessage {
  return {
    to: phone,
    template: LOGIN_TEMPLATE,
    params: [code],
    components: [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }],
  };
}

/** True when WhatsApp is configured, so login codes can be delivered. */
export function canSendLoginCodes(): boolean {
  return whatsAppConfig() !== null;
}

/** Send the code. Returns true when WhatsApp accepted it. Never logs the code. */
export async function sendLoginCode(phone: string, code: string): Promise<boolean> {
  const cfg = whatsAppConfig();
  if (!cfg) return false;
  try {
    await sendTemplate(cfg, loginCodeMessage(phone, code));
    return true;
  } catch (err) {
    console.error(`[auth] login code not sent: ${(err as Error).message}`);
    return false;
  }
}
