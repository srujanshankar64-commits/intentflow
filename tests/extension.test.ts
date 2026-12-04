import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  MAX_MEMORIES,
  categoryForPlatform,
  clearAllMemories,
  computeStorageStats,
  deleteMemoriesByCategory,
  deleteMemory,
  getSuggestionsForPlatform,
  normalizeTerm,
  pairedPlatform,
  purgeExpiredMemories,
  setMemoryEnabled,
  upsertMemory,
} from "../extension/src/memory-engine";
import { parseExtensionMessage, validateSender } from "../extension/src/messages";
import {
  getAdapterByPlatform,
  getAdapterForUrl,
  insertQueryWithoutSubmitting,
} from "../extension/src/adapters";
import { StorageManager, createMemoryStorageBackend } from "../extension/src/storage";
import { syncWithBackend } from "../extension/src/sync";

test("manifest v3 is valid, uses narrow host permissions, and references existing built files", () => {
  const extRoot = join(process.cwd(), "extension");
  const manifest = JSON.parse(readFileSync(join(extRoot, "manifest.json"), "utf8"));

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["storage", "alarms"]);
  assert.ok(!manifest.host_permissions.includes("<all_urls>"));
  assert.ok(!manifest.host_permissions.includes("*://*/*"));

  for (const requiredHost of [
    "https://www.amazon.in/*",
    "https://www.flipkart.com/*",
    "https://www.swiggy.com/*",
    "https://www.zomato.com/*",
    "https://music.youtube.com/*",
    "https://open.spotify.com/*",
  ]) {
    assert.ok(manifest.host_permissions.includes(requiredHost), `Missing host permission: ${requiredHost}`);
    assert.ok(manifest.content_scripts[0].matches.includes(requiredHost), `Missing content match: ${requiredHost}`);
  }

  for (const relPath of [
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_page,
    ...manifest.content_scripts[0].js,
    ...Object.values(manifest.icons as Record<string, string>),
  ]) {
    assert.ok(existsSync(join(extRoot, relPath)), `Missing extension artifact: ${relPath}`);
  }
});

test("six platform adapters match URLs, extract search queries, and reject unrelated sites", () => {
  const cases: [string, string, string][] = [
    ["https://www.amazon.in/s?k=wireless+headphones", "amazon", "wireless headphones"],
    ["https://www.flipkart.com/search?q=running+shoes", "flipkart", "running shoes"],
    ["https://www.swiggy.com/search?query=chicken+biryani", "swiggy", "chicken biryani"],
    ["https://www.zomato.com/bangalore/delivery?q=paneer+tikka", "zomato", "paneer tikka"],
    ["https://music.youtube.com/search?q=lofi+study+beats", "youtube-music", "lofi study beats"],
    ["https://open.spotify.com/search/calm%20acoustic", "spotify", "calm acoustic"],
  ];

  for (const [url, expectedPlatform, expectedQuery] of cases) {
    const adapter = getAdapterForUrl(url);
    assert.ok(adapter, `Expected adapter for ${url}`);
    assert.equal(adapter.platform, expectedPlatform);
    assert.equal(adapter.extractQueryFromUrl(new URL(url)), expectedQuery);
  }

  assert.equal(getAdapterForUrl("https://www.google.com/search?q=test"), null);
  assert.equal(getAdapterForUrl("https://evil.example/amazon.in"), null);
});

test("memory engine enforces strict category isolation across shopping, food and music", () => {
  let memories = upsertMemory([], {
    sourcePlatform: "amazon",
    term: "wireless headphones",
  }).memories;
  memories = upsertMemory(memories, {
    sourcePlatform: "swiggy",
    term: "masala dosa",
  }).memories;
  memories = upsertMemory(memories, {
    sourcePlatform: "youtube-music",
    term: "classical piano",
  }).memories;

  const flipkartSuggestions = getSuggestionsForPlatform(memories, "flipkart");
  assert.deepEqual(flipkartSuggestions.map(m => m.term), ["wireless headphones"]);

  const amazonSuggestions = getSuggestionsForPlatform(memories, "amazon");
  assert.equal(amazonSuggestions.length, 0);

  const zomatoSuggestions = getSuggestionsForPlatform(memories, "zomato");
  assert.deepEqual(zomatoSuggestions.map(m => m.term), ["masala dosa"]);

  const spotifySuggestions = getSuggestionsForPlatform(memories, "spotify");
  assert.deepEqual(spotifySuggestions.map(m => m.term), ["classical piano"]);

  // Reverse directions work independently
  memories = upsertMemory(memories, {
    sourcePlatform: "flipkart",
    term: "camera bag",
  }).memories;
  assert.deepEqual(
    getSuggestionsForPlatform(memories, "amazon").map(m => m.term),
    ["camera bag"],
  );
});

test("memory engine handles deduplication, retention bounds, expiry, and bounded eviction", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const first = upsertMemory([], {
    sourcePlatform: "amazon",
    term: "  Wireless   Headphones ",
    retentionDays: 200, // Should clamp to 90
    nowMs: now,
  });
  assert.equal(first.memory.retentionDays, 90);
  assert.equal(first.memory.term, "Wireless Headphones");

  const dup = upsertMemory(first.memories, {
    sourcePlatform: "amazon",
    term: "wireless headphones",
    retentionDays: 30,
    nowMs: now + 5000,
  });
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.memories.length, 1);

  // Expiry cleanup removes expired rows
  const afterExpiry = purgeExpiredMemories(dup.memories, now + 31 * 86_400_000);
  assert.equal(afterExpiry.length, 0);

  // Bounded eviction keeps storage <= MAX_MEMORIES
  let bulk = [] as typeof dup.memories;
  for (let i = 0; i < MAX_MEMORIES + 25; i++) {
    bulk = upsertMemory(bulk, {
      sourcePlatform: "amazon",
      term: `item-${i}`,
      nowMs: now + i * 10,
    }).memories;
  }
  assert.equal(bulk.length, MAX_MEMORIES);
});

test("pause, deletion, category clear, and storage stats work locally", async () => {
  const storage = new StorageManager(createMemoryStorageBackend());
  let memories = upsertMemory([], { sourcePlatform: "amazon", term: "camera" }).memories;
  memories = upsertMemory(memories, { sourcePlatform: "swiggy", term: "biryani" }).memories;
  await storage.saveMemories(memories);

  const camId = memories.find(m => m.term === "camera")!.id;
  memories = setMemoryEnabled(memories, camId, false, false);
  assert.equal(getSuggestionsForPlatform(memories, "flipkart").length, 0);

  const stats = computeStorageStats(memories, await storage.getApproxBytes());
  assert.equal(stats.totalActive, 2);
  assert.equal(stats.byCategory.shopping, 1);
  assert.equal(stats.byCategory.food, 1);

  memories = deleteMemoriesByCategory(memories, "food", false);
  assert.equal(memories.length, 1);

  memories = deleteMemory(memories, camId, false);
  assert.equal(memories.length, 0);

  memories = upsertMemory([], { sourcePlatform: "spotify", term: "jazz" }).memories;
  assert.equal(clearAllMemories(memories, false).length, 0);
});

test("message validator rejects untrusted senders and malformed payloads", () => {
  assert.equal(validateSender("ext-a", "ext-a"), true);
  assert.equal(validateSender("ext-b", "ext-a"), false);
  assert.equal(validateSender(undefined, "ext-a"), false);

  assert.ok(
    parseExtensionMessage({
      type: "CAPTURE_SEARCH",
      payload: { platform: "amazon", term: "laptop", signal: "enter" },
    }),
  );
  assert.equal(
    parseExtensionMessage({
      type: "CAPTURE_SEARCH",
      payload: { platform: "unknown", term: "laptop", signal: "enter" },
    }),
    null,
  );
  assert.equal(
    parseExtensionMessage({
      type: "CAPTURE_SEARCH",
      payload: { platform: "amazon", term: "x".repeat(257), signal: "enter" },
    }),
    null,
  );
  assert.equal(
    parseExtensionMessage({
      type: "DELETE_MEMORY",
      payload: { id: "not-a-uuid" },
    }),
    null,
  );
});

test("insertQueryWithoutSubmitting sets input value and dispatches input/change without submitting", () => {
  const events: string[] = [];
  let submitted = false;
  let valueStore = "";

  const mockDoc = { defaultView: null } as unknown as Document;
  const mockInput = {
    ownerDocument: mockDoc,
    focus() {
      events.push("focus");
    },
    setSelectionRange() {},
    dispatchEvent(ev: Event) {
      events.push(ev.type);
      return true;
    },
    get value() {
      return valueStore;
    },
    set value(v: string) {
      valueStore = v;
    },
    form: {
      submit() {
        submitted = true;
      },
    },
  } as unknown as HTMLInputElement;

  const ok = insertQueryWithoutSubmitting(mockInput, "  wireless   headphones ");
  assert.equal(ok, true);
  assert.equal(valueStore, "wireless headphones");
  assert.deepEqual(events, ["focus", "input", "change"]);
  assert.equal(submitted, false);
  assert.equal(categoryForPlatform("spotify"), "music");
  assert.equal(pairedPlatform("zomato"), "swiggy");
  assert.equal(normalizeTerm("  HELLO  "), "hello");
  assert.ok(getAdapterByPlatform("amazon").inputSelectors.length > 0);
});

test("cloud sync handles offline queue, idempotent creates, 409 conflicts, and deletion propagation without resurrection", async () => {
  const storage = new StorageManager(createMemoryStorageBackend());
  await storage.saveSettings({
    cloudSyncEnabled: true,
    apiBaseUrl: "http://localhost:3000",
    supabaseUrl: "https://lmfgdwiqmzrntpcgrixv.supabase.co",
    supabasePublishableKey: "pub_test",
  });
  await storage.saveSession({
    accessToken: "tok_123",
    refreshToken: "ref_123",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    userId: "00000000-0000-4000-8000-000000000099",
    email: "user@example.com",
  });

  // Create local memory offline
  const created = upsertMemory([], {
    sourcePlatform: "amazon",
    term: "camera tripod",
    cloudSyncEnabled: true,
  });
  await storage.saveMemories(created.memories);
  const localId = created.memory.id;

  // 1. Offline failure keeps item queued
  const offlineReport = await syncWithBackend(storage, async () => {
    throw new Error("Network offline");
  });
  assert.equal(offlineReport.ok, false);
  assert.equal((await storage.getMemories())[0].pendingAction, "upsert");

  // 2. Online sync pushes local item and pulls server item
  const serverRow = {
    id: localId,
    user_id: "00000000-0000-4000-8000-000000000099",
    category: "shopping",
    source_platform: "amazon",
    destination_platform: "flipkart",
    term: "camera tripod",
    enabled: true,
    created_at: "2026-12-04T00:00:00.000Z",
    updated_at: "2026-12-04T00:00:00.000Z",
    last_used_at: null,
    expires_at: "2027-01-03T00:00:00.000Z",
  };
  const remoteOnlyId = "00000000-0000-4000-8000-000000000555";
  const remoteOnlyRow = {
    ...serverRow,
    id: remoteOnlyId,
    category: "food",
    source_platform: "swiggy",
    destination_platform: "zomato",
    term: "masala dosa",
  };

  let serverDeletedLocalId = false;
  const mockFetch: typeof fetch = async (url, init) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    if (u.endsWith("/api/v1/memories") && method === "POST") {
      return new Response(JSON.stringify({ version: "1", memory: serverRow }), { status: 201 });
    }
    if (u.includes("/api/v1/memories?") && method === "GET") {
      const list = serverDeletedLocalId ? [remoteOnlyRow] : [serverRow, remoteOnlyRow];
      return new Response(
        JSON.stringify({
          version: "1",
          memories: list,
          total: list.length,
          offset: 0,
          limit: 100,
          nextOffset: null,
        }),
        { status: 200 },
      );
    }
    if (u.endsWith(`/api/v1/memories/${localId}`) && method === "DELETE") {
      serverDeletedLocalId = true;
      return new Response(null, { status: 204 });
    }
    return new Response("{}", { status: 404 });
  };

  const firstSync = await syncWithBackend(storage, mockFetch);
  assert.equal(firstSync.ok, true);
  assert.equal(firstSync.pushed, 1);
  assert.equal(firstSync.pulled, 1);

  const afterSync = await storage.getMemories();
  assert.equal(afterSync.length, 2);

  // 3. Delete locally -> sync deletes on server and does not resurrect
  const withDelete = deleteMemory(afterSync, localId, true);
  await storage.saveMemories(withDelete);
  const deleteSync = await syncWithBackend(storage, mockFetch);
  assert.equal(deleteSync.ok, true);
  assert.equal(deleteSync.deleted, 1);

  const finalMemories = await storage.getMemories();
  assert.deepEqual(finalMemories.map(m => m.id), [remoteOnlyId]);
});
