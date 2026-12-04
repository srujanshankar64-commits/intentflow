import assert from "node:assert/strict";
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
let checks = 0;
async function get(path, status = 200, options) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(20000), ...options });
  assert.equal(response.status, status, `${path}: unexpected HTTP status`); checks++;
  return response;
}
for (const path of ["/", "/workspace", "/workspace/benchmark", "/workspace/intent", "/workspace/synonyms", "/workspace/analytics", "/workspace/developer", "/workspace/memory", "/workspace/settings", "/auth/signin", "/auth/signup"]) {
  const response = await get(path); assert.match(await response.text(), /IntentFlow/);
}
const result = await (await get("/api/v1/search?prefix=CAM&limit=2")).json();
assert.equal(result.totalMatches, 7); assert.equal(result.returned, 2); assert.equal(result.nextOffset, 2);
assert.equal(result.results[0].text, "Camera phone");
const empty = await (await get("/api/v1/search?prefix=not-in-catalogue")).json(); assert.equal(empty.totalMatches, 0);
const all = await (await get("/api/v1/search?prefix=&limit=100")).json(); assert.equal(all.totalMatches, 30);
await get("/api/v1/search?limit=-1", 400);
await get("/api/v1/search?prefix=" + "x".repeat(257), 400);
const post = body => ({ method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify(body) });
for (const [prefix, size] of [["cam",100], ["phone",1000], ["",10000]]) {
  const run = await (await get("/api/v1/benchmark",200,post({prefix,size}))).json(); assert.equal(run.equivalent,true); assert.equal(run.scan.entriesExamined,size);
}
await get("/api/v1/benchmark",400,post({prefix:"a",size:999999}));
await get("/api/v1/benchmark",403,{...post({prefix:"a",size:100}),headers:{"Content-Type":"application/json",Origin:"https://untrusted.example"}});
await get("/api/v1/benchmark",400,{...post({}),body:"{"});
await get("/api/v1/benchmark",415,{method:"POST",body:"hello"});
await get("/api/v1/memories",401);
await get("/api/v1/memories",401,{headers:{Authorization:"Bearer not-a-token"}});
const cfg = await (await get("/api/v1/config")).json();
assert.equal(cfg.version, "1");
const discover = await (await get("/api/v1/discover?prefix=shoes&category=shopping")).json();
assert.ok(discover.totalMatches >= 1);
await get("/api/v1/ai/intent", cfg.geminiConfigured ? 401 : 200, post({query:"phone"}));
await get("/api/v1/events",401,post({prefix:"cam",consent:true}));
await get("/api/v1/synonyms",401,post({term:"camera"}));
const preflight = await get("/api/v1/memories",204,{method:"OPTIONS",headers:{Origin:"https://untrusted.example"}});
assert.equal(preflight.headers.has("Access-Control-Allow-Origin"),false);
console.log(`${checks} HTTP checks passed. Catalogue source: ${result.metadata.source}.`);
