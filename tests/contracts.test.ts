import { test } from "node:test";
import assert from "node:assert/strict";
import { benchmarkSchema, intentSchema, memoryInputSchema, searchQuerySchema, platformGroups } from "../src/lib/contracts";
import { AppError, errorResponse, readJson } from "../src/lib/api/errors";
test("search defaults, bounds, strict fields and malformed numbers", () => {
  assert.deepEqual(searchQuerySchema.parse({}), { prefix: "", limit: 10, offset: 0 });
  for (const input of [{ limit: "x" }, { limit: 0 }, { limit: 101 }, { offset: -1 }, { offset: 1.5 }, { prefix: "x".repeat(257) }, { unexpected: true }]) assert.equal(searchQuerySchema.safeParse(input).success, false);
  assert.equal(benchmarkSchema.safeParse({ prefix: "a", size: 100000000 }).success, false);
});
test("all memory journeys enforce same category and different platforms", () => {
  for (const [category, [sourcePlatform, destinationPlatform]] of Object.entries(platformGroups)) {
    assert.equal(memoryInputSchema.safeParse({ category, sourcePlatform, destinationPlatform, term: "example" }).success, true);
    assert.equal(memoryInputSchema.safeParse({ category, sourcePlatform, destinationPlatform: sourcePlatform, term: "example" }).success, false);
  }
  for (const override of [{ destinationPlatform: "spotify" }, { category: "food" }, { retentionDays: 91 }, { term: " " }, { user_id: "other-user" }]) assert.equal(memoryInputSchema.safeParse({ category: "shopping", sourcePlatform: "amazon", destinationPlatform: "flipkart", term: "camera", ...override }).success, false);
});
test("AI output rejects invented result fields and invalid categories", () => {
  assert.equal(intentSchema.safeParse({ category: "shopping", terms: ["phone"], products: ["fiction"] }).success, false);
  assert.equal(intentSchema.safeParse({ category: "other", terms: [] }).success, false);
});
test("bounded JSON reader handles malformed, wrong content type and large bodies", async () => {
  const request = (body: string, type = "application/json") => new Request("http://localhost", { method: "POST", headers: { "Content-Type": type }, body });
  assert.deepEqual(await readJson(request('{"ok":true}')), { ok: true });
  await assert.rejects(readJson(request("{")), (e: AppError) => e.code === "INVALID_JSON");
  await assert.rejects(readJson(request("{}", "text/plain")), (e: AppError) => e.status === 415);
  await assert.rejects(readJson(request("x".repeat(9000))), (e: AppError) => e.status === 413);
});
test("error contracts do not reveal raw errors", async () => {
  const result = errorResponse(new Error("private provider credential"));
  assert.equal(result.status, 500);
  assert.ok(!(await result.text()).includes("credential"));
  const invalid = searchQuerySchema.safeParse({ limit: -1 });
  if (!invalid.success) assert.equal(errorResponse(invalid.error).status, 400);
});
