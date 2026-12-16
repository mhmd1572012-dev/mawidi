import { test } from "node:test";
import assert from "node:assert/strict";
import { loginCodeMessage, sendLoginCodeWhatsApp, whatsAppConfig } from "../src/lib/whatsapp.ts";

test("whatsapp is off until token and phone number id are both set", () => {
  assert.equal(whatsAppConfig({}), null);
  assert.equal(whatsAppConfig({ WHATSAPP_TOKEN: "t" }), null);
  assert.equal(whatsAppConfig({ WHATSAPP_PHONE_NUMBER_ID: "1" }), null);
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "123" });
  assert.deepEqual(cfg, { token: "t", phoneNumberId: "123", template: "mawidi_login_code", lang: "ar", apiVersion: "v26.0" });
});

test("the code goes in the template body and the copy-code button", () => {
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "123" })!;
  const msg = loginCodeMessage(cfg, "966500000000", "042917");
  assert.equal(msg.to, "966500000000");
  assert.equal(msg.template.name, "mawidi_login_code");
  assert.deepEqual(msg.template.components[0].parameters, [{ type: "text", text: "042917" }]);
  assert.equal(msg.template.components[1].sub_type, "url");
  assert.deepEqual(msg.template.components[1].parameters, [{ type: "text", text: "042917" }]);
});

test("sending posts to the phone number's messages endpoint with the token", async () => {
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "secret", WHATSAPP_PHONE_NUMBER_ID: "123" })!;
  let seen: { url: string; init: RequestInit } | null = null;
  const ok = await sendLoginCodeWhatsApp(cfg, "966500000000", "111111", (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch);
  assert.equal(ok, true);
  assert.equal(seen!.url, "https://graph.facebook.com/v26.0/123/messages");
  assert.equal((seen!.init.headers as Record<string, string>).Authorization, "Bearer secret");
});

test("a rejected or failed send reports false", async () => {
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "123" })!;
  const quiet = console.error;
  console.error = () => {};
  try {
    const rejected = await sendLoginCodeWhatsApp(cfg, "9665", "1", (async () => new Response("bad", { status: 400 })) as unknown as typeof fetch);
    const thrown = await sendLoginCodeWhatsApp(cfg, "9665", "1", (async () => { throw new TypeError("net"); }) as unknown as typeof fetch);
    assert.equal(rejected, false);
    assert.equal(thrown, false);
  } finally {
    console.error = quiet;
  }
});
