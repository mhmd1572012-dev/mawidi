import { test } from "node:test";
import assert from "node:assert/strict";
import { demoEnabled } from "../src/lib/demo.ts";

function withEnv(env: Record<string, string | undefined>, fn: () => void) {
  const saved = { NODE_ENV: process.env.NODE_ENV, MAWIDI_SEED_DEMO: process.env.MAWIDI_SEED_DEMO };
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try { fn(); } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("demo shop is off by default in production", () => {
  withEnv({ NODE_ENV: "production", MAWIDI_SEED_DEMO: undefined }, () => assert.equal(demoEnabled(), false));
});

test("demo shop is on by default in development", () => {
  withEnv({ NODE_ENV: "development", MAWIDI_SEED_DEMO: undefined }, () => assert.equal(demoEnabled(), true));
});

test("MAWIDI_SEED_DEMO overrides the default", () => {
  withEnv({ NODE_ENV: "production", MAWIDI_SEED_DEMO: "1" }, () => assert.equal(demoEnabled(), true));
  withEnv({ NODE_ENV: "development", MAWIDI_SEED_DEMO: "0" }, () => assert.equal(demoEnabled(), false));
});
