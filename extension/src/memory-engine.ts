import {
  PLATFORM_GROUPS,
  type Category,
  type LocalMemory,
  type Platform,
  type StorageStats,
} from "./types";

export const MAX_MEMORIES = 500;
export const MIN_RETENTION_DAYS = 1;
export const MAX_RETENTION_DAYS = 90;
export const DEFAULT_RETENTION_DAYS = 30;
export const MAX_TERM_LENGTH = 256;

const DAY_MS = 86_400_000;

/** Matches IntentFlow server normalization: Unicode NFKC, trimmed, collapsed spaces, lowercase. */
export function normalizeTerm(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function cleanTerm(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function clampRetentionDays(days: number | undefined): number {
  if (typeof days !== "number" || !Number.isFinite(days)) return DEFAULT_RETENTION_DAYS;
  const rounded = Math.trunc(days);
  return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, rounded));
}

export function categoryForPlatform(platform: Platform): Category {
  for (const [category, platforms] of Object.entries(PLATFORM_GROUPS) as [
    Category,
    readonly [Platform, Platform],
  ][]) {
    if (platforms.includes(platform)) return category;
  }
  throw new Error(`Unsupported platform: ${platform}`);
}

export function pairedPlatform(platform: Platform): Platform {
  const category = categoryForPlatform(platform);
  const [first, second] = PLATFORM_GROUPS[category];
  return platform === first ? second : first;
}

export function isValidPlatformPair(
  category: Category,
  sourcePlatform: Platform,
  destinationPlatform: Platform,
): boolean {
  const platforms = PLATFORM_GROUPS[category];
  return (
    platforms.includes(sourcePlatform) &&
    platforms.includes(destinationPlatform) &&
    sourcePlatform !== destinationPlatform
  );
}

export function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback RFC 4122 v4 generator for restricted environments
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isExpired(memory: LocalMemory, nowMs = Date.now()): boolean {
  const expiresMs = Date.parse(memory.expiresAt);
  return !Number.isFinite(expiresMs) || expiresMs <= nowMs;
}

export function purgeExpiredMemories(memories: LocalMemory[], nowMs = Date.now()): LocalMemory[] {
  return memories.filter(memory => {
    if (memory.deletedAt) return true; // Keep tombstones until deletion sync completes
    return !isExpired(memory, nowMs);
  });
}

export interface UpsertMemoryInput {
  category?: Category;
  sourcePlatform: Platform;
  destinationPlatform?: Platform;
  term: string;
  retentionDays?: number;
  cloudSyncEnabled?: boolean;
  nowMs?: number;
}

export interface UpsertResult {
  memories: LocalMemory[];
  memory: LocalMemory;
  deduplicated: boolean;
}

/**
 * Creates or refreshes a local memory with strict category isolation,
 * duplicate detection, retention clamping, and bounded storage eviction.
 */
export function upsertMemory(
  existingMemories: LocalMemory[],
  input: UpsertMemoryInput,
): UpsertResult {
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
    m =>
      !m.deletedAt &&
      m.category === category &&
      m.sourcePlatform === input.sourcePlatform &&
      m.destinationPlatform === destinationPlatform &&
      m.normalizedTerm === normalizedTerm,
  );

  if (duplicateIndex >= 0) {
    const prev = activeMemories[duplicateIndex];
    const termChanged = prev.term !== cleaned;
    const updated: LocalMemory = {
      ...prev,
      term: cleaned,
      normalizedTerm,
      retentionDays,
      updatedAt: nowIso,
      // Respect DB constraint: expires_at <= created_at + 90 days when synced to server
      expiresAt: prev.serverId
        ? new Date(
            Math.min(
              Date.parse(prev.createdAt) + MAX_RETENTION_DAYS * DAY_MS,
              nowMs + retentionDays * DAY_MS,
            ),
          ).toISOString()
        : expiresAt,
      ...(termChanged && input.cloudSyncEnabled && prev.serverId
        ? { pendingAction: "patch" as const, syncStatus: "pending" as const }
        : {}),
    };
    const next = [...activeMemories];
    next[duplicateIndex] = updated;
    return { memories: next, memory: updated, deduplicated: true };
  }

  const id = createUuid();
  const created: LocalMemory = {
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
    deletedAt: null,
  };

  let next = [created, ...activeMemories];
  if (next.length > MAX_MEMORIES) {
    next = enforceBounds(next, MAX_MEMORIES);
  }
  return { memories: next, memory: created, deduplicated: false };
}

function enforceBounds(memories: LocalMemory[], limit: number): LocalMemory[] {
  const active = memories.filter(m => !m.deletedAt);
  const tombstones = memories.filter(m => Boolean(m.deletedAt));
  if (active.length + tombstones.length <= limit) return memories;

  const sortedActive = [...active].sort((a, b) => {
    // Keep enabled & recently updated items; evict paused and oldest first
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });

  const keepCount = Math.max(0, limit - tombstones.length);
  return [...sortedActive.slice(0, keepCount), ...tombstones.slice(0, limit)];
}

/**
 * Returns enabled, unexpired, category-matched memories whose destination
 * strictly equals the active platform.
 */
export function getSuggestionsForPlatform(
  memories: LocalMemory[],
  destinationPlatform: Platform,
  prefix = "",
  nowMs = Date.now(),
  limit = 6,
): LocalMemory[] {
  const activeCategory = categoryForPlatform(destinationPlatform);
  const normalizedPrefix = normalizeTerm(prefix);

  return memories
    .filter(m => {
      if (m.deletedAt) return false;
      if (!m.enabled) return false;
      if (isExpired(m, nowMs)) return false;
      if (m.category !== activeCategory) return false;
      if (m.destinationPlatform !== destinationPlatform) return false;
      if (normalizedPrefix && !m.normalizedTerm.includes(normalizedPrefix)) return false;
      return true;
    })
    .sort((a, b) => {
      const aStarts = normalizedPrefix && a.normalizedTerm.startsWith(normalizedPrefix) ? 1 : 0;
      const bStarts = normalizedPrefix && b.normalizedTerm.startsWith(normalizedPrefix) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    })
    .slice(0, limit);
}

export function setMemoryEnabled(
  memories: LocalMemory[],
  id: string,
  enabled: boolean,
  cloudSyncEnabled: boolean,
  nowMs = Date.now(),
): LocalMemory[] {
  const nowIso = new Date(nowMs).toISOString();
  return memories.map(m => {
    if (m.id !== id || m.deletedAt) return m;
    return {
      ...m,
      enabled,
      updatedAt: nowIso,
      pendingAction: cloudSyncEnabled ? (m.serverId ? "patch" : "upsert") : m.pendingAction,
      syncStatus: cloudSyncEnabled ? "pending" : m.syncStatus === "synced" ? "pending" : "local",
    };
  });
}

export function markMemoryUsed(
  memories: LocalMemory[],
  id: string,
  cloudSyncEnabled: boolean,
  nowMs = Date.now(),
): LocalMemory[] {
  const nowIso = new Date(nowMs).toISOString();
  return memories.map(m => {
    if (m.id !== id || m.deletedAt) return m;
    return {
      ...m,
      lastUsedAt: nowIso,
      updatedAt: nowIso,
      pendingAction: cloudSyncEnabled && m.serverId ? "patch" : m.pendingAction,
      syncStatus: cloudSyncEnabled && m.serverId ? "pending" : m.syncStatus,
    };
  });
}

export function deleteMemory(
  memories: LocalMemory[],
  id: string,
  cloudSyncEnabled: boolean,
  nowMs = Date.now(),
): LocalMemory[] {
  const nowIso = new Date(nowMs).toISOString();
  return memories.flatMap(m => {
    if (m.id !== id) return [m];
    if (cloudSyncEnabled && m.serverId) {
      return [
        {
          ...m,
          deletedAt: nowIso,
          updatedAt: nowIso,
          pendingAction: "delete" as const,
          syncStatus: "pending" as const,
        },
      ];
    }
    return [];
  });
}

export function deleteMemoriesByCategory(
  memories: LocalMemory[],
  category: Category,
  cloudSyncEnabled: boolean,
  nowMs = Date.now(),
): LocalMemory[] {
  const nowIso = new Date(nowMs).toISOString();
  return memories.flatMap(m => {
    if (m.category !== category) return [m];
    if (cloudSyncEnabled && m.serverId) {
      return [
        {
          ...m,
          deletedAt: nowIso,
          updatedAt: nowIso,
          pendingAction: "delete" as const,
          syncStatus: "pending" as const,
        },
      ];
    }
    return [];
  });
}

export function clearAllMemories(
  memories: LocalMemory[],
  cloudSyncEnabled: boolean,
  nowMs = Date.now(),
): LocalMemory[] {
  const nowIso = new Date(nowMs).toISOString();
  return memories.flatMap(m => {
    if (cloudSyncEnabled && m.serverId) {
      return [
        {
          ...m,
          deletedAt: nowIso,
          updatedAt: nowIso,
          pendingAction: "delete" as const,
          syncStatus: "pending" as const,
        },
      ];
    }
    return [];
  });
}

export function computeStorageStats(
  memories: LocalMemory[],
  approxBytes: number,
  nowMs = Date.now(),
): StorageStats {
  const byCategory: Record<Category, number> = { shopping: 0, food: 0, music: 0 };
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
    conflictCount,
  };
}
