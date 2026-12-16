import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyError, sendTemplate, whatsAppConfig, WhatsAppError } from "../src/lib/whatsapp.ts";
import { cleanParam, decide, renderTemplate, retryDelayMinutes, templateParams } from "../src/lib/whatsapp-templates.ts";

const params = {
  customerName: "خالد",
  shopName: "صالون أحمد",
  when: "الأحد ٢٠ ديسمبر الساعة ٥:٠٠ م",
  time: "٥:٠٠ م",
  link: "https://mawidi.app/salon-ahmed/b/ABC123",
};

test("templates fill their variables in order", () => {
  assert.deepEqual(templateParams("reminder", params), ["صالون أحمد", "٥:٠٠ م", params.link]);
  const text = renderTemplate("confirmation", templateParams("confirmation", params));
  assert.ok(text.startsWith("أهلاً خالد، تم تأكيد حجزك في صالون أحمد يوم الأحد"));
  assert.ok(text.includes(params.link));
  assert.ok(!/\{\{\d+\}\}/.test(text));
});

test("template variables lose newlines, tabs and long runs of spaces", () => {
  assert.equal(cleanParam(" صالون\nأحمد\t  للحلاقة "), "صالون أحمد للحلاقة");
});

test("messages for cancelled or started appointments are skipped", () => {
  const now = new Date("2026-12-20T10:00:00Z");
  const later = new Date("2026-12-20T12:00:00Z");
  assert.deepEqual(decide({ status: "confirmed", startsAt: later }, now), { send: true });
  assert.deepEqual(decide({ status: "cancelled", startsAt: later }, now), { send: false, reason: "booking_cancelled" });
  assert.deepEqual(decide({ status: "no_show", startsAt: later }, now), { send: false, reason: "booking_no_show" });
  assert.deepEqual(decide({ status: "confirmed", startsAt: now }, now), { send: false, reason: "too_late" });
  assert.deepEqual(decide(null, now), { send: false, reason: "booking_missing" });
  assert.deepEqual([1, 2, 3, 4].map(retryDelayMinutes), [1, 4, 9, 16]);
});

test("WhatsApp is off until the token and phone number id are set", () => {
  assert.equal(whatsAppConfig({}), null);
  assert.equal(whatsAppConfig({ WHATSAPP_TOKEN: "t" }), null);
  assert.deepEqual(whatsAppConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "123" }), {
    token: "t",
    phoneNumberId: "123",
    apiUrl: "https://graph.facebook.com/v26.0",
    language: "ar",
  });
});

test("WhatsApp errors are sorted into retry, give up, and stop", () => {
  const rate = classifyError(400, { error: { code: 131056, message: "pair rate limit" } });
  assert.equal(rate.retryable, true);
  assert.equal(rate.fatal, false);
  const bad = classifyError(400, { error: { code: 131026, message: "undeliverable" } });
  assert.equal(bad.retryable, false);
  const token = classifyError(401, { error: { code: 190, message: "expired" } });
  assert.equal(token.fatal, true);
  const template = classifyError(404, { error: { code: 132001, message: "template does not exist" } });
  assert.equal(template.fatal, true);
  assert.equal(classifyError(503, {}).retryable, true);
});

test("sendTemplate posts a template message and returns its id", async (t) => {
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Response.json({ messaging_product: "whatsapp", messages: [{ id: "wamid.1" }] });
  });
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "tok", WHATSAPP_PHONE_NUMBER_ID: "555" })!;
  const id = await sendTemplate(cfg, { to: "966500000000", template: "mawidi_booking_reminder", params: ["a", "b", "c"] });
  assert.equal(id, "wamid.1");
  assert.equal(calls[0].url, "https://graph.facebook.com/v26.0/555/messages");
  assert.equal((calls[0].init.headers as Record<string, string>).authorization, "Bearer tok");
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.type, "template");
  assert.equal(body.to, "966500000000");
  assert.deepEqual(body.template.language, { code: "ar" });
  assert.deepEqual(body.template.components[0].parameters, [
    { type: "text", text: "a" },
    { type: "text", text: "b" },
    { type: "text", text: "c" },
  ]);
});

test("sendTemplate turns a Graph API error into a WhatsAppError", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { code: 131048, message: "spam rate limit" } }, { status: 400 }),
  );
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "tok", WHATSAPP_PHONE_NUMBER_ID: "555" })!;
  await assert.rejects(
    sendTemplate(cfg, { to: "966500000000", template: "x", params: [] }),
    (e: unknown) => e instanceof WhatsAppError && e.retryable && !e.fatal,
  );
});

test("sendTemplate adds extra components such as a copy-code button", async (t) => {
  let body: { template: { components: unknown[] } } | undefined;
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    return Response.json({ messages: [{ id: "wamid.2" }] });
  });
  const cfg = whatsAppConfig({ WHATSAPP_TOKEN: "tok", WHATSAPP_PHONE_NUMBER_ID: "555" })!;
  const button = { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text" as const, text: "123456" }] };
  await sendTemplate(cfg, { to: "966500000000", template: "mawidi_login_code", params: ["123456"], components: [button] });
  assert.deepEqual(body!.template.components, [
    { type: "body", parameters: [{ type: "text", text: "123456" }] },
    button,
  ]);
});
