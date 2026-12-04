// extension/src/messages.ts
var VALID_CATEGORIES = /* @__PURE__ */ new Set(["shopping", "food", "music"]);
var VALID_PLATFORMS = /* @__PURE__ */ new Set([
  "amazon",
  "flipkart",
  "swiggy",
  "zomato",
  "youtube-music",
  "spotify"
]);
var VALID_SIGNALS = /* @__PURE__ */ new Set(["submit", "enter", "button", "url", "manual"]);
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function validateSender(senderId, ownExtensionId) {
  return Boolean(senderId && ownExtensionId && senderId === ownExtensionId);
}
function parseExtensionMessage(raw) {
  if (!isRecord(raw) || typeof raw.type !== "string") return null;
  const payload = isRecord(raw.payload) ? raw.payload : {};
  switch (raw.type) {
    case "CAPTURE_SEARCH": {
      const platform = payload.platform;
      const term = payload.term;
      const signal = payload.signal;
      if (typeof platform !== "string" || !VALID_PLATFORMS.has(platform) || typeof term !== "string" || term.trim().length < 1 || term.trim().length > 256 || typeof signal !== "string" || !VALID_SIGNALS.has(signal)) {
        return null;
      }
      return {
        type: "CAPTURE_SEARCH",
        payload: {
          platform,
          term,
          signal
        }
      };
    }
    case "GET_SUGGESTIONS": {
      const platform = payload.platform;
      if (typeof platform !== "string" || !VALID_PLATFORMS.has(platform)) return null;
      const prefix = typeof payload.prefix === "string" ? payload.prefix.slice(0, 256) : void 0;
      return { type: "GET_SUGGESTIONS", payload: { platform, prefix } };
    }
    case "MARK_MEMORY_USED": {
      if (typeof payload.id !== "string" || !UUID_RE.test(payload.id)) return null;
      return { type: "MARK_MEMORY_USED", payload: { id: payload.id } };
    }
    case "GET_STATE":
    case "CLEAR_ALL_MEMORIES":
    case "SYNC_NOW":
    case "AUTH_SIGN_OUT":
      return { type: raw.type };
    case "SET_CAPTURE_ENABLED": {
      if (typeof payload.enabled !== "boolean") return null;
      return { type: "SET_CAPTURE_ENABLED", payload: { enabled: payload.enabled } };
    }
    case "SET_SETTINGS": {
      const patch = {};
      if (typeof payload.captureEnabled === "boolean") patch.captureEnabled = payload.captureEnabled;
      if (typeof payload.cloudSyncEnabled === "boolean") patch.cloudSyncEnabled = payload.cloudSyncEnabled;
      if (typeof payload.suggestionsEnabled === "boolean") patch.suggestionsEnabled = payload.suggestionsEnabled;
      if (typeof payload.retentionDays === "number" && Number.isFinite(payload.retentionDays)) {
        patch.retentionDays = payload.retentionDays;
      }
      if (typeof payload.apiBaseUrl === "string" && /^https?:\/\/.+/.test(payload.apiBaseUrl.trim())) {
        patch.apiBaseUrl = payload.apiBaseUrl.trim().replace(/\/+$/, "");
      }
      if (typeof payload.supabaseUrl === "string" && /^https:\/\/.+/.test(payload.supabaseUrl.trim())) {
        patch.supabaseUrl = payload.supabaseUrl.trim().replace(/\/+$/, "");
      }
      if (typeof payload.supabasePublishableKey === "string") {
        patch.supabasePublishableKey = payload.supabasePublishableKey.trim();
      }
      return { type: "SET_SETTINGS", payload: patch };
    }
    case "CREATE_MANUAL_MEMORY": {
      const { category, sourcePlatform, destinationPlatform, term, retentionDays } = payload;
      if (typeof category !== "string" || !VALID_CATEGORIES.has(category) || typeof sourcePlatform !== "string" || !VALID_PLATFORMS.has(sourcePlatform) || typeof destinationPlatform !== "string" || !VALID_PLATFORMS.has(destinationPlatform) || typeof term !== "string" || term.trim().length < 1 || term.trim().length > 256) {
        return null;
      }
      return {
        type: "CREATE_MANUAL_MEMORY",
        payload: {
          category,
          sourcePlatform,
          destinationPlatform,
          term,
          retentionDays: typeof retentionDays === "number" ? retentionDays : void 0
        }
      };
    }
    case "TOGGLE_MEMORY": {
      if (typeof payload.id !== "string" || !UUID_RE.test(payload.id) || typeof payload.enabled !== "boolean") {
        return null;
      }
      return { type: "TOGGLE_MEMORY", payload: { id: payload.id, enabled: payload.enabled } };
    }
    case "DELETE_MEMORY": {
      if (typeof payload.id !== "string" || !UUID_RE.test(payload.id)) return null;
      return { type: "DELETE_MEMORY", payload: { id: payload.id } };
    }
    case "DELETE_CATEGORY": {
      if (typeof payload.category !== "string" || !VALID_CATEGORIES.has(payload.category)) {
        return null;
      }
      return { type: "DELETE_CATEGORY", payload: { category: payload.category } };
    }
    case "AUTH_SIGN_IN": {
      if (typeof payload.email !== "string" || !payload.email.includes("@") || typeof payload.password !== "string" || payload.password.length < 8) {
        return null;
      }
      return { type: "AUTH_SIGN_IN", payload: { email: payload.email.trim(), password: payload.password } };
    }
    case "RESOLVE_CONFLICT": {
      if (typeof payload.id !== "string" || !UUID_RE.test(payload.id) || payload.strategy !== "keep-local" && payload.strategy !== "accept-server") {
        return null;
      }
      return { type: "RESOLVE_CONFLICT", payload: { id: payload.id, strategy: payload.strategy } };
    }
    case "INSERT_SUGGESTION_INTO_TAB": {
      if (typeof payload.term !== "string" || !payload.term.trim() || typeof payload.memoryId !== "string" || !UUID_RE.test(payload.memoryId)) {
        return null;
      }
      return {
        type: "INSERT_SUGGESTION_INTO_TAB",
        payload: { term: payload.term, memoryId: payload.memoryId }
      };
    }
    default:
      return null;
  }
}

// extension/src/types.ts
var PLATFORM_GROUPS = {
  shopping: ["amazon", "flipkart"],
  food: ["swiggy", "zomato"],
  music: ["youtube-music", "spotify"]
};

// extension/src/memory-engine.ts
var MAX_MEMORIES = 500;
var MIN_RETENTION_DAYS = 1;
var MAX_RETENTION_DAYS = 90;
var DEFAULT_RETENTION_DAYS = 30;
var MAX_TERM_LENGTH = 256;
var DAY_MS = 864e5;
function normalizeTerm(value) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}
function cleanTerm(value) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}
function clampRetentionDays(days) {
  if (typeof days !== "number" || !Number.isFinite(days)) return DEFAULT_RETENTION_DAYS;
  const rounded = Math.trunc(days);
  return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, rounded));
}
function categoryForPlatform(platform) {
  for (const [category, platforms] of Object.entries(PLATFORM_GROUPS)) {
    if (platforms.includes(platform)) return category;
  }
  throw new Error(`Unsupported platform: ${platform}`);
}
function pairedPlatform(platform) {
  const category = categoryForPlatform(platform);
  const [first, second] = PLATFORM_GROUPS[category];
  return platform === first ? second : first;
}
function isValidPlatformPair(category, sourcePlatform, destinationPlatform) {
  const platforms = PLATFORM_GROUPS[category];
  return platforms.includes(sourcePlatform) && platforms.includes(destinationPlatform) && sourcePlatform !== destinationPlatform;
}
function createUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = bytes[6] & 15 | 64;
  bytes[8] = bytes[8] & 63 | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function isExpired(memory, nowMs = Date.now()) {
  const expiresMs = Date.parse(memory.expiresAt);
  return !Number.isFinite(expiresMs) || expiresMs <= nowMs;
}
function purgeExpiredMemories(memories, nowMs = Date.now()) {
  return memories.filter((memory) => {
    if (memory.deletedAt) return true;
    return !isExpired(memory, nowMs);
  });
}
function upsertMemory(existingMemories, input) {
  const nowMs = input.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleaned = cleanTerm(input.term);
  if (!cleaned || cleaned.length > MAX_TERM_LENGTH) {
    throw new Error("Search term must be 1 to 256 characters.");
  }
  const category = input.category ?? categoryForPlatform(input.sourcePlatform);
  const destinationPlatform = input.destinationPlatform ?? pairedPlatform(input.sourcePlatform);
  if (!isValidPlatformPair(category, input.sourcePlatform, destinationPlatform)) {
    throw new Error("Source and destination must be distinct platforms in the same category.");
  }
  const retentionDays = clampRetentionDays(input.retentionDays);
  const normalizedTerm = normalizeTerm(cleaned);
  const expiresAt = new Date(nowMs + retentionDays * DAY_MS).toISOString();
  const activeMemories = purgeExpiredMemories(existingMemories, nowMs);
  const duplicateIndex = activeMemories.findIndex(
    (m) => !m.deletedAt && m.category === category && m.sourcePlatform === input.sourcePlatform && m.destinationPlatform === destinationPlatform && m.normalizedTerm === normalizedTerm
  );
  if (duplicateIndex >= 0) {
    const prev = activeMemories[duplicateIndex];
    const termChanged = prev.term !== cleaned;
    const updated = {
      ...prev,
      term: cleaned,
      normalizedTerm,
      retentionDays,
      updatedAt: nowIso,
      // Respect DB constraint: expires_at <= created_at + 90 days when synced to server
      expiresAt: prev.serverId ? new Date(
        Math.min(
          Date.parse(prev.createdAt) + MAX_RETENTION_DAYS * DAY_MS,
          nowMs + retentionDays * DAY_MS
        )
      ).toISOString() : expiresAt,
      ...termChanged && input.cloudSyncEnabled && prev.serverId ? { pendingAction: "patch", syncStatus: "pending" } : {}
    };
    const next2 = [...activeMemories];
    next2[duplicateIndex] = updated;
    return { memories: next2, memory: updated, deduplicated: true };
  }
  const id = createUuid();
  const created = {
    id,
    category,
    sourcePlatform: input.sourcePlatform,
    destinationPlatform,
    term: cleaned,
    normalizedTerm,
    enabled: true,
    retentionDays,
    createdAt: nowIso,
    updatedAt: nowIso,
    lastUsedAt: null,
    expiresAt,
    serverId: null,
    serverUpdatedAt: null,
    syncStatus: input.cloudSyncEnabled ? "pending" : "local",
    syncError: null,
    pendingAction: input.cloudSyncEnabled ? "upsert" : null,
    deletedAt: null
  };
  let next = [created, ...activeMemories];
  if (next.length > MAX_MEMORIES) {
    next = enforceBounds(next, MAX_MEMORIES);
  }
  return { memories: next, memory: created, deduplicated: false };
}
function enforceBounds(memories, limit) {
  const active = memories.filter((m) => !m.deletedAt);
  const tombstones = memories.filter((m) => Boolean(m.deletedAt));
  if (active.length + tombstones.length <= limit) return memories;
  const sortedActive = [...active].sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
  const keepCount = Math.max(0, limit - tombstones.length);
  return [...sortedActive.slice(0, keepCount), ...tombstones.slice(0, limit)];
}
function getSuggestionsForPlatform(memories, destinationPlatform, prefix = "", nowMs = Date.now(), limit = 6) {
  const activeCategory = categoryForPlatform(destinationPlatform);
  const normalizedPrefix = normalizeTerm(prefix);
  return memories.filter((m) => {
    if (m.deletedAt) return false;
    if (!m.enabled) return false;
    if (isExpired(m, nowMs)) return false;
    if (m.category !== activeCategory) return false;
    if (m.destinationPlatform !== destinationPlatform) return false;
    if (normalizedPrefix && !m.normalizedTerm.includes(normalizedPrefix)) return false;
    return true;
  }).sort((a, b) => {
    const aStarts = normalizedPrefix && a.normalizedTerm.startsWith(normalizedPrefix) ? 1 : 0;
    const bStarts = normalizedPrefix && b.normalizedTerm.startsWith(normalizedPrefix) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  }).slice(0, limit);
}
function setMemoryEnabled(memories, id, enabled, cloudSyncEnabled, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  return memories.map((m) => {
    if (m.id !== id || m.deletedAt) return m;
    return {
      ...m,
      enabled,
      updatedAt: nowIso,
      pendingAction: cloudSyncEnabled ? m.serverId ? "patch" : "upsert" : m.pendingAction,
      syncStatus: cloudSyncEnabled ? "pending" : m.syncStatus === "synced" ? "pending" : "local"
    };
  });
}
function markMemoryUsed(memories, id, cloudSyncEnabled, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  return memories.map((m) => {
    if (m.id !== id || m.deletedAt) return m;
    return {
      ...m,
      lastUsedAt: nowIso,
      updatedAt: nowIso,
      pendingAction: cloudSyncEnabled && m.serverId ? "patch" : m.pendingAction,
      syncStatus: cloudSyncEnabled && m.serverId ? "pending" : m.syncStatus
    };
  });
}
function deleteMemory(memories, id, cloudSyncEnabled, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  return memories.flatMap((m) => {
    if (m.id !== id) return [m];
    if (cloudSyncEnabled && m.serverId) {
      return [
        {
          ...m,
          deletedAt: nowIso,
          updatedAt: nowIso,
          pendingAction: "delete",
          syncStatus: "pending"
        }
      ];
    }
    return [];
  });
}
function deleteMemoriesByCategory(memories, category, cloudSyncEnabled, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  return memories.flatMap((m) => {
    if (m.category !== category) return [m];
    if (cloudSyncEnabled && m.serverId) {
      return [
        {
          ...m,
          deletedAt: nowIso,
          updatedAt: nowIso,
          pendingAction: "delete",
          syncStatus: "pending"
        }
      ];
    }
    return [];
  });
}
function clearAllMemories(memories, cloudSyncEnabled, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  return memories.flatMap((m) => {
    if (cloudSyncEnabled && m.serverId) {
      return [
        {
          ...m,
          deletedAt: nowIso,
          updatedAt: nowIso,
          pendingAction: "delete",
          syncStatus: "pending"
        }
      ];
    }
    return [];
  });
}
function computeStorageStats(memories, approxBytes, nowMs = Date.now()) {
  const byCategory = { shopping: 0, food: 0, music: 0 };
  let totalActive = 0;
  let totalDeletedPending = 0;
  let pendingSyncCount = 0;
  let conflictCount = 0;
  for (const m of memories) {
    if (m.syncStatus === "pending") pendingSyncCount++;
    if (m.syncStatus === "conflict") conflictCount++;
    if (m.deletedAt) {
      totalDeletedPending++;
      continue;
    }
    if (isExpired(m, nowMs)) continue;
    totalActive++;
    byCategory[m.category]++;
  }
  return {
    totalActive,
    totalDeletedPending,
    byCategory,
    approxBytes,
    maxMemories: MAX_MEMORIES,
    pendingSyncCount,
    conflictCount
  };
}

// extension/src/storage.ts
var STORAGE_KEYS = {
  MEMORIES: "intentflow_memories_v1",
  SETTINGS: "intentflow_settings_v1",
  SESSION: "intentflow_session_v1",
  TOMBSTONE_IDS: "intentflow_tombstones_v1"
};
var DEFAULT_SETTINGS = {
  captureEnabled: true,
  retentionDays: DEFAULT_RETENTION_DAYS,
  cloudSyncEnabled: false,
  apiBaseUrl: "http://localhost:3000",
  supabaseUrl: "https://lmfgdwiqmzrntpcgrixv.supabase.co",
  supabasePublishableKey: "",
  suggestionsEnabled: true,
  lastSyncAt: null,
  lastSyncError: null
};
function createChromeStorageBackend() {
  return {
    get: (keys) => chrome.storage.local.get(keys),
    set: (items) => chrome.storage.local.set(items),
    remove: (keys) => chrome.storage.local.remove(keys),
    getBytesInUse: () => chrome.storage.local.getBytesInUse ? chrome.storage.local.getBytesInUse(null) : Promise.resolve(0)
  };
}
var StorageManager = class {
  constructor(backend = createChromeStorageBackend()) {
    this.backend = backend;
  }
  backend;
  async getMemories() {
    const raw = (await this.backend.get([STORAGE_KEYS.MEMORIES]))[STORAGE_KEYS.MEMORIES];
    if (!Array.isArray(raw)) return [];
    const cleaned = purgeExpiredMemories(raw);
    if (cleaned.length !== raw.length) {
      await this.saveMemories(cleaned);
    }
    return cleaned;
  }
  async saveMemories(memories) {
    await this.backend.set({ [STORAGE_KEYS.MEMORIES]: memories.slice(0, MAX_MEMORIES) });
  }
  async getTombstoneIds() {
    const raw = (await this.backend.get([STORAGE_KEYS.TOMBSTONE_IDS]))[STORAGE_KEYS.TOMBSTONE_IDS];
    return Array.isArray(raw) ? raw : [];
  }
  async addTombstoneIds(ids) {
    if (!ids.length) return;
    const current = new Set(await this.getTombstoneIds());
    for (const id of ids) current.add(id);
    const list = [...current].slice(-MAX_MEMORIES);
    await this.backend.set({ [STORAGE_KEYS.TOMBSTONE_IDS]: list });
  }
  async removeTombstoneIds(ids) {
    if (!ids.length) return;
    const removeSet = new Set(ids);
    const remaining = (await this.getTombstoneIds()).filter((id) => !removeSet.has(id));
    await this.backend.set({ [STORAGE_KEYS.TOMBSTONE_IDS]: remaining });
  }
  async getSettings() {
    const raw = (await this.backend.get([STORAGE_KEYS.SETTINGS]))[STORAGE_KEYS.SETTINGS];
    if (!raw || typeof raw !== "object") return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...raw };
  }
  async saveSettings(patch) {
    const next = { ...await this.getSettings(), ...patch };
    await this.backend.set({ [STORAGE_KEYS.SETTINGS]: next });
    return next;
  }
  async getSession() {
    const raw = (await this.backend.get([STORAGE_KEYS.SESSION]))[STORAGE_KEYS.SESSION];
    if (!raw || typeof raw !== "object") return null;
    const s = raw;
    if (!s.accessToken || !s.refreshToken || !s.userId) return null;
    return s;
  }
  async saveSession(session) {
    if (!session) {
      await this.backend.remove([STORAGE_KEYS.SESSION]);
      return;
    }
    await this.backend.set({ [STORAGE_KEYS.SESSION]: session });
  }
  async getApproxBytes() {
    if (this.backend.getBytesInUse) {
      const bytes = await this.backend.getBytesInUse();
      if (bytes > 0) return bytes;
    }
    const all = await this.backend.get([
      STORAGE_KEYS.MEMORIES,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.SESSION,
      STORAGE_KEYS.TOMBSTONE_IDS
    ]);
    return new TextEncoder().encode(JSON.stringify(all)).byteLength;
  }
};

// extension/src/sync.ts
async function signInWithSupabase(supabaseUrl, publishableKey, email, password, fetchImpl = fetch) {
  if (!supabaseUrl || !publishableKey) {
    throw new Error("Configure Supabase URL and Publishable Key in Settings first.");
  }
  const response = await fetchImpl(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publishableKey
    },
    body: JSON.stringify({ email, password })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token || !data.refresh_token || !data.user?.id) {
    throw new Error(data.error_description || data.msg || "Sign-in failed. Check your email, password and confirmation.");
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Math.floor(Date.now() / 1e3) + (data.expires_in ?? 3600),
    userId: data.user.id,
    email: data.user.email ?? email
  };
}
async function refreshSupabaseSession(supabaseUrl, publishableKey, refreshToken, fetchImpl = fetch) {
  const response = await fetchImpl(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publishableKey
    },
    body: JSON.stringify({ refresh_token: refreshToken })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token || !data.refresh_token || !data.user?.id) {
    throw new Error(data.error_description || data.msg || "Session expired. Please sign in again.");
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Math.floor(Date.now() / 1e3) + (data.expires_in ?? 3600),
    userId: data.user.id,
    email: data.user.email ?? ""
  };
}
async function ensureValidSession(settings, storage2, fetchImpl) {
  const session = await storage2.getSession();
  if (!session) return null;
  const nowSec = Math.floor(Date.now() / 1e3);
  if (session.expiresAt - 60 > nowSec) {
    return session;
  }
  if (!settings.supabaseUrl || !settings.supabasePublishableKey) {
    return session;
  }
  try {
    const refreshed = await refreshSupabaseSession(
      settings.supabaseUrl,
      settings.supabasePublishableKey,
      session.refreshToken,
      fetchImpl
    );
    await storage2.saveSession(refreshed);
    return refreshed;
  } catch {
    await storage2.saveSession(null);
    return null;
  }
}
function originDeniedMessage() {
  const originHint = typeof chrome !== "undefined" && chrome.runtime?.id ? `chrome-extension://${chrome.runtime.id}` : "your extension origin";
  return `Origin denied (403). Add ${originHint} to EXTENSION_ORIGINS on the backend.`;
}
function fromServerRecord(record) {
  const createdMs = Date.parse(record.created_at);
  const expiresMs = Date.parse(record.expires_at);
  const retentionDays = clampRetentionDays(
    Number.isFinite(createdMs) && Number.isFinite(expiresMs) ? Math.round((expiresMs - createdMs) / 864e5) : 30
  );
  return {
    id: record.id,
    category: record.category,
    sourcePlatform: record.source_platform,
    destinationPlatform: record.destination_platform,
    term: record.term,
    normalizedTerm: normalizeTerm(record.term),
    enabled: record.enabled,
    retentionDays,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    lastUsedAt: record.last_used_at,
    expiresAt: record.expires_at,
    serverId: record.id,
    serverUpdatedAt: record.updated_at,
    syncStatus: "synced",
    syncError: null,
    pendingAction: null,
    deletedAt: null
  };
}
async function syncWithBackend(storage2, fetchImpl = fetch) {
  const settings = await storage2.getSettings();
  if (!settings.cloudSyncEnabled) {
    return { ok: true, pushed: 0, pulled: 0, deleted: 0, conflicts: 0 };
  }
  const session = await ensureValidSession(settings, storage2, fetchImpl);
  if (!session) {
    const msg = "Sign in to sync memories with your IntentFlow account.";
    await storage2.saveSettings({ lastSyncError: msg });
    return { ok: false, pushed: 0, pulled: 0, deleted: 0, conflicts: 0, error: msg };
  }
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.accessToken}`
  };
  let memories = purgeExpiredMemories(await storage2.getMemories());
  const tombstones = new Set(await storage2.getTombstoneIds());
  let pushed = 0;
  let pulled = 0;
  let deleted = 0;
  let conflicts = 0;
  try {
    const nextMemories = [];
    for (const memory of memories) {
      if (memory.pendingAction === "delete") {
        const targetId = memory.serverId ?? memory.id;
        const res = await fetchImpl(`${settings.apiBaseUrl}/api/v1/memories/${targetId}`, {
          method: "DELETE",
          headers
        });
        if (res.status === 204 || res.status === 404) {
          tombstones.add(targetId);
          await storage2.addTombstoneIds([targetId]);
          deleted++;
          continue;
        }
        nextMemories.push({
          ...memory,
          syncStatus: "error",
          syncError: `Delete sync failed (${res.status})`
        });
        continue;
      }
      nextMemories.push(memory);
    }
    memories = nextMemories;
    for (let i = 0; i < memories.length; i++) {
      const m = memories[i];
      if (!m.pendingAction) continue;
      if (m.pendingAction === "upsert") {
        const res = await fetchImpl(`${settings.apiBaseUrl}/api/v1/memories`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            clientId: m.id,
            category: m.category,
            sourcePlatform: m.sourcePlatform,
            destinationPlatform: m.destinationPlatform,
            term: m.term,
            enabled: m.enabled,
            retentionDays: clampRetentionDays(m.retentionDays)
          })
        });
        const body = await res.json();
        if (res.ok && body.memory) {
          memories[i] = {
            ...fromServerRecord(body.memory),
            retentionDays: m.retentionDays
          };
          pushed++;
        } else if (res.status === 409) {
          memories[i] = {
            ...m,
            syncStatus: "conflict",
            syncError: body.error?.message ?? "Conflict with existing server record."
          };
          conflicts++;
        } else if (res.status === 403) {
          memories[i] = { ...m, syncStatus: "error", syncError: originDeniedMessage() };
        } else {
          memories[i] = {
            ...m,
            syncStatus: "error",
            syncError: body.error?.message ?? `Sync failed (${res.status})`
          };
        }
      } else if (m.pendingAction === "patch") {
        const targetId = m.serverId ?? m.id;
        const patchBody = {
          enabled: m.enabled,
          term: m.term
        };
        if (m.lastUsedAt) patchBody.lastUsed = true;
        if (m.serverUpdatedAt) patchBody.expectedUpdatedAt = m.serverUpdatedAt;
        const res = await fetchImpl(`${settings.apiBaseUrl}/api/v1/memories/${targetId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify(patchBody)
        });
        const body = await res.json();
        if (res.ok && body.memory) {
          memories[i] = {
            ...fromServerRecord(body.memory),
            retentionDays: m.retentionDays
          };
          pushed++;
        } else if (res.status === 409) {
          memories[i] = {
            ...m,
            syncStatus: "conflict",
            syncError: body.error?.message ?? "Modified on server since last sync."
          };
          conflicts++;
        } else if (res.status === 404) {
          memories[i] = {
            ...m,
            serverId: null,
            serverUpdatedAt: null,
            pendingAction: "upsert",
            syncStatus: "pending"
          };
        } else if (res.status === 403) {
          memories[i] = { ...m, syncStatus: "error", syncError: originDeniedMessage() };
        } else {
          memories[i] = {
            ...m,
            syncStatus: "error",
            syncError: body.error?.message ?? `Patch failed (${res.status})`
          };
        }
      }
    }
    const remoteRecords = [];
    for (let offset = 0; ; ) {
      const res = await fetchImpl(
        `${settings.apiBaseUrl}/api/v1/memories?offset=${offset}&limit=100`,
        { method: "GET", headers }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error?.message ?? `Failed to fetch server memories (${res.status})`);
      }
      const page = await res.json();
      remoteRecords.push(...page.memories);
      if (page.nextOffset === null) break;
      offset = page.nextOffset;
    }
    const remoteIds = new Set(remoteRecords.map((r) => r.id));
    const localById = /* @__PURE__ */ new Map();
    for (const m of memories) {
      localById.set(m.serverId ?? m.id, m);
    }
    const confirmedDeleted = [...tombstones].filter((id) => !remoteIds.has(id));
    if (confirmedDeleted.length) {
      await storage2.removeTombstoneIds(confirmedDeleted);
    }
    const merged = [];
    const handledIds = /* @__PURE__ */ new Set();
    for (const remote of remoteRecords) {
      if (tombstones.has(remote.id)) continue;
      const local = localById.get(remote.id);
      if (!local) {
        merged.push(fromServerRecord(remote));
        handledIds.add(remote.id);
        pulled++;
      } else if (local.pendingAction) {
        if (local.serverUpdatedAt && remote.updated_at !== local.serverUpdatedAt) {
          merged.push({
            ...local,
            syncStatus: "conflict",
            syncError: "Changed both locally and on server."
          });
          conflicts++;
        } else {
          merged.push(local);
        }
        handledIds.add(remote.id);
      } else {
        if (local.serverUpdatedAt !== remote.updated_at) {
          merged.push(fromServerRecord(remote));
          pulled++;
        } else {
          merged.push(local);
        }
        handledIds.add(remote.id);
      }
    }
    for (const m of memories) {
      const key = m.serverId ?? m.id;
      if (handledIds.has(key)) continue;
      if (m.pendingAction || m.syncStatus === "local" || m.syncStatus === "conflict" || m.syncStatus === "error") {
        merged.push(m);
      }
    }
    await storage2.saveMemories(merged);
    await storage2.saveSettings({
      lastSyncAt: (/* @__PURE__ */ new Date()).toISOString(),
      lastSyncError: conflicts ? `${conflicts} sync conflict(s) need review.` : null
    });
    return { ok: true, pushed, pulled, deleted, conflicts };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed (offline or server unreachable).";
    await storage2.saveMemories(memories);
    await storage2.saveSettings({ lastSyncError: message });
    return { ok: false, pushed, pulled, deleted, conflicts, error: message };
  }
}

// extension/src/background.ts
var storage = new StorageManager();
var CLEANUP_ALARM = "intentflow-cleanup";
var SYNC_ALARM = "intentflow-sync";
function registerAlarms() {
  try {
    chrome.alarms.create(CLEANUP_ALARM, { periodInMinutes: 60 });
    chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 5 });
  } catch {
  }
}
async function runCleanup() {
  const current = await storage.getMemories();
  const cleaned = purgeExpiredMemories(current);
  if (cleaned.length !== current.length) {
    await storage.saveMemories(cleaned);
  }
}
async function handleExtensionMessage(rawMessage) {
  const message = parseExtensionMessage(rawMessage);
  if (!message) {
    return { ok: false, error: "Invalid message payload." };
  }
  const settings = await storage.getSettings();
  switch (message.type) {
    case "GET_STATE": {
      const [memories, approxBytes, session] = await Promise.all([
        storage.getMemories(),
        storage.getApproxBytes(),
        storage.getSession()
      ]);
      const activeMemories = memories.filter((m) => !m.deletedAt);
      const stats = computeStorageStats(memories, approxBytes);
      return {
        ok: true,
        settings,
        stats,
        memories: activeMemories,
        session: session ? { email: session.email, userId: session.userId } : null
      };
    }
    case "CAPTURE_SEARCH": {
      if (!settings.captureEnabled) {
        return { ok: true, captured: false, reason: "paused" };
      }
      const memories = await storage.getMemories();
      const result = upsertMemory(memories, {
        sourcePlatform: message.payload.platform,
        term: message.payload.term,
        retentionDays: settings.retentionDays,
        cloudSyncEnabled: settings.cloudSyncEnabled
      });
      await storage.saveMemories(result.memories);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true, captured: true, memory: result.memory, deduplicated: result.deduplicated };
    }
    case "GET_SUGGESTIONS": {
      if (!settings.suggestionsEnabled) {
        return { ok: true, suggestions: [] };
      }
      const memories = await storage.getMemories();
      const suggestions = getSuggestionsForPlatform(
        memories,
        message.payload.platform,
        message.payload.prefix ?? ""
      );
      return { ok: true, suggestions };
    }
    case "MARK_MEMORY_USED": {
      const memories = await storage.getMemories();
      const updated = markMemoryUsed(memories, message.payload.id, settings.cloudSyncEnabled);
      await storage.saveMemories(updated);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true };
    }
    case "SET_CAPTURE_ENABLED": {
      const next = await storage.saveSettings({ captureEnabled: message.payload.enabled });
      return { ok: true, settings: next };
    }
    case "SET_SETTINGS": {
      const next = await storage.saveSettings(message.payload);
      if (next.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true, settings: next };
    }
    case "CREATE_MANUAL_MEMORY": {
      const memories = await storage.getMemories();
      const result = upsertMemory(memories, {
        category: message.payload.category,
        sourcePlatform: message.payload.sourcePlatform,
        destinationPlatform: message.payload.destinationPlatform,
        term: message.payload.term,
        retentionDays: message.payload.retentionDays ?? settings.retentionDays,
        cloudSyncEnabled: settings.cloudSyncEnabled
      });
      await storage.saveMemories(result.memories);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true, memory: result.memory };
    }
    case "TOGGLE_MEMORY": {
      const memories = await storage.getMemories();
      const updated = setMemoryEnabled(
        memories,
        message.payload.id,
        message.payload.enabled,
        settings.cloudSyncEnabled
      );
      await storage.saveMemories(updated);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true };
    }
    case "DELETE_MEMORY": {
      const memories = await storage.getMemories();
      const updated = deleteMemory(memories, message.payload.id, settings.cloudSyncEnabled);
      await storage.saveMemories(updated);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true };
    }
    case "DELETE_CATEGORY": {
      const memories = await storage.getMemories();
      const updated = deleteMemoriesByCategory(
        memories,
        message.payload.category,
        settings.cloudSyncEnabled
      );
      await storage.saveMemories(updated);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true };
    }
    case "CLEAR_ALL_MEMORIES": {
      const memories = await storage.getMemories();
      const updated = clearAllMemories(memories, settings.cloudSyncEnabled);
      await storage.saveMemories(updated);
      if (settings.cloudSyncEnabled) {
        void syncWithBackend(storage);
      }
      return { ok: true };
    }
    case "SYNC_NOW": {
      const report = await syncWithBackend(storage);
      return { ok: report.ok, report };
    }
    case "AUTH_SIGN_IN": {
      try {
        const session = await signInWithSupabase(
          settings.supabaseUrl,
          settings.supabasePublishableKey,
          message.payload.email,
          message.payload.password
        );
        await storage.saveSession(session);
        const nextSettings = await storage.saveSettings({
          cloudSyncEnabled: true,
          lastSyncError: null
        });
        const report = await syncWithBackend(storage);
        return { ok: true, session: { email: session.email, userId: session.userId }, settings: nextSettings, report };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Authentication failed."
        };
      }
    }
    case "AUTH_SIGN_OUT": {
      await storage.saveSession(null);
      const nextSettings = await storage.saveSettings({ cloudSyncEnabled: false, lastSyncError: null });
      return { ok: true, settings: nextSettings };
    }
    case "RESOLVE_CONFLICT": {
      const memories = await storage.getMemories();
      const target = memories.find((m) => m.id === message.payload.id);
      if (!target) return { ok: false, error: "Memory not found." };
      if (message.payload.strategy === "keep-local") {
        const updated = memories.map(
          (m) => m.id === target.id ? {
            ...m,
            serverUpdatedAt: null,
            pendingAction: m.serverId ? "patch" : "upsert",
            syncStatus: "pending",
            syncError: null
          } : m
        );
        await storage.saveMemories(updated);
      } else {
        const updated = memories.map(
          (m) => m.id === target.id ? { ...m, serverUpdatedAt: null, pendingAction: null, syncStatus: "synced", syncError: null } : m
        );
        await storage.saveMemories(updated);
      }
      const report = await syncWithBackend(storage);
      return { ok: report.ok, report };
    }
    case "INSERT_SUGGESTION_INTO_TAB": {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) return { ok: false, error: "No active tab found." };
      try {
        const res = await chrome.tabs.sendMessage(activeTab.id, {
          type: "APPLY_SUGGESTION",
          payload: message.payload
        });
        return res;
      } catch {
        return {
          ok: false,
          error: "Open a compatible destination page (e.g., Flipkart, Zomato, Spotify) to insert."
        };
      }
    }
  }
}
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onInstalled.addListener(() => {
    registerAlarms();
    void runCleanup();
  });
  chrome.runtime.onStartup.addListener(() => {
    registerAlarms();
    void runCleanup();
  });
  chrome.alarms?.onAlarm.addListener((alarm) => {
    if (alarm.name === CLEANUP_ALARM) {
      void runCleanup();
    } else if (alarm.name === SYNC_ALARM) {
      void (async () => {
        const settings = await storage.getSettings();
        if (settings.cloudSyncEnabled) {
          await syncWithBackend(storage);
        }
      })();
    }
  });
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!validateSender(sender.id, chrome.runtime.id)) {
      sendResponse({ ok: false, error: "Untrusted sender." });
      return false;
    }
    void handleExtensionMessage(message).then(sendResponse).catch(
      (err) => sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Extension error."
      })
    );
    return true;
  });
}
export {
  handleExtensionMessage
};
