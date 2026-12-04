import { test } from "node:test";
import assert from "node:assert/strict";
import { interpretIntent, enforceAiLimit } from "../src/lib/ai/gemini";
import { AppError } from "../src/lib/api/errors";
test("Gemini boundary validates successful output and safely handles missing config/provider errors", async () => {
  const originalFetch = globalThis.fetch;
  const oldKey = process.env.GEMINI_API_KEY; const oldModel = process.env.GEMINI_MODEL;
  try {
    delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_MODEL;
    await assert.rejects(interpretIntent("phone"), (e: AppError) => e.code === "AI_NOT_CONFIGURED");
    process.env.GEMINI_API_KEY = "test-only-not-a-key"; process.env.GEMINI_MODEL = "test-model";
    globalThis.fetch = async (url, init) => {
      assert.ok(!String(url).includes("test-only"));
      assert.equal((init?.headers as Record<string, string>)["x-goog-api-key"], "test-only-not-a-key");
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"category":"shopping","terms":["phone"]}' }] } }] });
    };
    assert.deepEqual(await interpretIntent("phone"), { category: "shopping", terms: ["phone"] });
    for (const status of [429, 401, 500]) {
      globalThis.fetch = async () => new Response("sensitive provider details", { status });
      await assert.rejects(interpretIntent("phone"), (e: AppError) => e.status === (status === 429 ? 429 : 502) && !e.message.includes("sensitive"));
    }
    globalThis.fetch = async () => { throw new Error("timeout"); };
    await assert.rejects(interpretIntent("phone"), (e: AppError) => e.status === 504);
    for (const text of ["not json", '{"category":"unknown","terms":[]}', '{"category":"shopping","terms":["phone"],"products":["invented"]}']) {
      globalThis.fetch = async () => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
      await assert.rejects(interpretIntent("phone"), (e: AppError) => e.code === "AI_INVALID_RESPONSE");
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = oldModel;
  }
});
test("per-user AI limit rejects a sixth call without blocking another user", () => {
  for (let i = 0; i < 5; i++) enforceAiLimit("test-a");
  assert.throws(() => enforceAiLimit("test-a"), (e: AppError) => e.status === 429);
  assert.doesNotThrow(() => enforceAiLimit("test-b"));
});
test("Gemini failure diagnostics log HTTP status and sanitized error without leaking keys or user queries", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.GEMINI_MODEL;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => { logged.push(args); };
  try {
    process.env.GEMINI_API_KEY = "test-secret-api-key-value";
    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    globalThis.fetch = async () => new Response(
      JSON.stringify({
        error: {
          code: 403,
          status: "PERMISSION_DENIED",
          message: "Key test-secret-api-key-value or AIzaFakeLeakToken1234567 is restricted",
        },
      }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );

    await assert.rejects(
      interpretIntent("private user search query"),
      (e: AppError) => e.code === "AI_UNAVAILABLE" && e.status === 502 && e.message === "The AI service is temporarily unavailable.",
    );

    assert.equal(logged.length, 1);
    const serialized = JSON.stringify(logged[0]);
    assert.ok(serialized.includes('"httpStatus":403'));
    assert.ok(serialized.includes('"providerCode":403'));
    assert.ok(serialized.includes('"providerStatus":"PERMISSION_DENIED"'));
    assert.ok(serialized.includes("[REDACTED]"));
    assert.ok(!serialized.includes("test-secret-api-key-value"));
    assert.ok(!serialized.includes("AIzaFakeLeakToken1234567"));
    assert.ok(!serialized.includes("private user search query"));
  } finally {
    console.error = originalError;
    globalThis.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = oldModel;
  }
});
