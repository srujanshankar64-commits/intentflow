import { DEFAULT_RETENTION_DAYS, MAX_MEMORIES, purgeExpiredMemories } from "./memory-engine";
import type { ExtensionAuthSession, ExtensionSettings, LocalMemory } from "./types";

export const STORAGE_KEYS = {
  MEMORIES: "intentflow_memories_v1",
  SETTINGS: "intentflow_settings_v1",
  SESSION: "intentflow_session_v1",
  TOMBSTONE_IDS: "intentflow_tombstones_v1",
} as const;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  captureEnabled: true,
  retentionDays: DEFAULT_RETENTION_DAYS,
  cloudSyncEnabled: false,
  apiBaseUrl: "http://localhost:3000",
  supabaseUrl: "https://lmfgdwiqmzrntpcgrixv.supabase.co",
  supabasePublishableKey: "",
  suggestionsEnabled: true,
  lastSyncAt: null,
  lastSyncError: null,
};

export interface StorageBackend {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
  getBytesInUse?(): Promise<number>;
}

export function createChromeStorageBackend(): StorageBackend {
  return {
    get: keys => chrome.storage.local.get(keys),
    set: items => chrome.storage.local.set(items),
    remove: keys => chrome.storage.local.remove(keys),
    getBytesInUse: () =>
      chrome.storage.local.getBytesInUse
        ? chrome.storage.local.getBytesInUse(null)
        : Promise.resolve(0),
  };
}

export function createMemoryStorageBackend(initial: Record<string, unknown> = {}): StorageBackend {
  const store = new Map<string, unknown>(Object.entries(initial));
  return {
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const key of keys) {
        if (store.has(key)) out[key] = structuredClone(store.get(key));
      }
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) {
        store.set(k, structuredClone(v));
      }
    },
    async remove(keys) {
      for (const key of keys) store.delete(key);
    },
    async getBytesInUse() {
      const serialized = JSON.stringify(Object.fromEntries(store.entries()));
      return new TextEncoder().encode(serialized).byteLength;
    },
  };
}

export class StorageManager {
  constructor(private readonly backend: StorageBackend = createChromeStorageBackend()) {}

  async getMemories(): Promise<LocalMemory[]> {
    const raw = (await this.backend.get([STORAGE_KEYS.MEMORIES]))[STORAGE_KEYS.MEMORIES];
    if (!Array.isArray(raw)) return [];
    const cleaned = purgeExpiredMemories(raw as LocalMemory[]);
    if (cleaned.length !== raw.length) {
      await this.saveMemories(cleaned);
    }
    return cleaned;
  }

  async saveMemories(memories: LocalMemory[]): Promise<void> {
    await this.backend.set({ [STORAGE_KEYS.MEMORIES]: memories.slice(0, MAX_MEMORIES) });
  }

  async getTombstoneIds(): Promise<string[]> {
    const raw = (await this.backend.get([STORAGE_KEYS.TOMBSTONE_IDS]))[STORAGE_KEYS.TOMBSTONE_IDS];
    return Array.isArray(raw) ? (raw as string[]) : [];
  }

  async addTombstoneIds(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const current = new Set(await this.getTombstoneIds());
    for (const id of ids) current.add(id);
    // Keep bounded to last 500 tombstones
    const list = [...current].slice(-MAX_MEMORIES);
    await this.backend.set({ [STORAGE_KEYS.TOMBSTONE_IDS]: list });
  }

  async removeTombstoneIds(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const removeSet = new Set(ids);
    const remaining = (await this.getTombstoneIds()).filter(id => !removeSet.has(id));
    await this.backend.set({ [STORAGE_KEYS.TOMBSTONE_IDS]: remaining });
  }

  async getSettings(): Promise<ExtensionSettings> {
    const raw = (await this.backend.get([STORAGE_KEYS.SETTINGS]))[STORAGE_KEYS.SETTINGS];
    if (!raw || typeof raw !== "object") return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(raw as Partial<ExtensionSettings>) };
  }

  async saveSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
    const next = { ...(await this.getSettings()), ...patch };
    await this.backend.set({ [STORAGE_KEYS.SETTINGS]: next });
    return next;
  }

  async getSession(): Promise<ExtensionAuthSession | null> {
    const raw = (await this.backend.get([STORAGE_KEYS.SESSION]))[STORAGE_KEYS.SESSION];
    if (!raw || typeof raw !== "object") return null;
    const s = raw as Partial<ExtensionAuthSession>;
    if (!s.accessToken || !s.refreshToken || !s.userId) return null;
    return s as ExtensionAuthSession;
  }

  async saveSession(session: ExtensionAuthSession | null): Promise<void> {
    if (!session) {
      await this.backend.remove([STORAGE_KEYS.SESSION]);
      return;
    }
    await this.backend.set({ [STORAGE_KEYS.SESSION]: session });
  }

  async getApproxBytes(): Promise<number> {
    if (this.backend.getBytesInUse) {
      const bytes = await this.backend.getBytesInUse();
      if (bytes > 0) return bytes;
    }
    const all = await this.backend.get([
      STORAGE_KEYS.MEMORIES,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.SESSION,
      STORAGE_KEYS.TOMBSTONE_IDS,
    ]);
    return new TextEncoder().encode(JSON.stringify(all)).byteLength;
  }
}
