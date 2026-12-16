import { test } from "node:test";
import assert from "node:assert/strict";
import { loginCodeMessage, sendLoginCode } from "../src/lib/login-code.ts";

test("the login code fills the template body and the copy-code button", () => {
  const msg = loginCodeMessage("966500000000", "042917");
  assert.equal(msg.to, "966500000000");
  assert.equal(msg.template, "mawidi_login_code");
  assert.deepEqual(msg.params, ["042917"]);
  assert.deepEqual(msg.components, [
    { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "042917" }] },
  ]);
});

test("sending a login code reports true only when WhatsApp accepts it", async () => {
  const saved = { fetch: globalThis.fetch, token: process.env.WHATSAPP_TOKEN, id: process.env.WHATSAPP_PHONE_NUMBER_ID, err: console.error };
  console.error = () => {};
  try {
    delete process.env.WHATSAPP_TOKEN;
    assert.equal(await sendLoginCode("9665", "111111"), false); // not configured

    process.env.WHATSAPP_TOKEN = "t";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
    let body: { template: { components: unknown[] } } | null = null;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return Response.json({ messages: [{ id: "wamid.1" }] });
    }) as unknown as typeof fetch;
    assert.equal(await sendLoginCode("9665", "111111"), true);
    assert.equal(body!.template.components.length, 2);

    globalThis.fetch = (async () => Response.json({ error: { code: 132001, message: "template missing" } }, { status: 404 })) as unknown as typeof fetch;
    assert.equal(await sendLoginCode("9665", "111111"), false);

    globalThis.fetch = (async () => { throw new TypeError("offline"); }) as unknown as typeof fetch;
    assert.equal(await sendLoginCode("9665", "111111"), false);
  } finally {
    globalThis.fetch = saved.fetch;
    console.error = saved.err;
    if (saved.token === undefined) delete process.env.WHATSAPP_TOKEN; else process.env.WHATSAPP_TOKEN = saved.token;
    if (saved.id === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID; else process.env.WHATSAPP_PHONE_NUMBER_ID = saved.id;
  }
});
