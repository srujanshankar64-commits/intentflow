import { clampRetentionDays, normalizeTerm, purgeExpiredMemories } from "./memory-engine";
import type { StorageManager } from "./storage";
import type { Category, ExtensionAuthSession, ExtensionSettings, LocalMemory, Platform } from "./types";

interface ServerMemoryRecord {
  id: string;
  user_id: string;
  category: Category;
  source_platform: Platform;
  destination_platform: Platform;
  term: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
  last_used_at: string | null;
  expires_at: string;
}

export interface SyncReport {
  ok: boolean;
  pushed: number;
  pulled: number;
  deleted: number;
  conflicts: number;
  error?: string;
}

export async function signInWithSupabase(
  supabaseUrl: string,
  publishableKey: string,
  email: string,
  password: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ExtensionAuthSession> {
  if (!supabaseUrl || !publishableKey) {
    throw new Error("Configure Supabase URL and Publishable Key in Settings first.");
  }

  const response = await fetchImpl(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publishableKey,
    },
    body: JSON.stringify({ email, password }),
  });

  const data = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { id?: string; email?: string };
    error_description?: string;
    msg?: string;
  };

  if (!response.ok || !data.access_token || !data.refresh_token || !data.user?.id) {
    throw new Error(data.error_description || data.msg || "Sign-in failed. Check your email, password and confirmation.");
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    userId: data.user.id,
    email: data.user.email ?? email,
  };
}

export async function refreshSupabaseSession(
  supabaseUrl: string,
  publishableKey: string,
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ExtensionAuthSession> {
  const response = await fetchImpl(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publishableKey,
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });

  const data = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { id?: string; email?: string };
    error_description?: string;
    msg?: string;
  };

  if (!response.ok || !data.access_token || !data.refresh_token || !data.user?.id) {
    throw new Error(data.error_description || data.msg || "Session expired. Please sign in again.");
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    userId: data.user.id,
    email: data.user.email ?? "",
  };
}

async function ensureValidSession(
  settings: ExtensionSettings,
  storage: StorageManager,
  fetchImpl: typeof fetch,
): Promise<ExtensionAuthSession | null> {
  const session = await storage.getSession();
  if (!session) return null;

  const nowSec = Math.floor(Date.now() / 1000);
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
      fetchImpl,
    );
    await storage.saveSession(refreshed);
    return refreshed;
  } catch {
    await storage.saveSession(null);
    return null;
  }
}

function originDeniedMessage() {
  const originHint =
    typeof chrome !== "undefined" && chrome.runtime?.id
      ? `chrome-extension://${chrome.runtime.id}`
      : "your extension origin";
  return `Origin denied (403). Add ${originHint} to EXTENSION_ORIGINS on the backend.`;
}

function fromServerRecord(record: ServerMemoryRecord): LocalMemory {
  const createdMs = Date.parse(record.created_at);
  const expiresMs = Date.parse(record.expires_at);
  const retentionDays = clampRetentionDays(
    Number.isFinite(createdMs) && Number.isFinite(expiresMs)
      ? Math.round((expiresMs - createdMs) / 86_400_000)
      : 30,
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
    deletedAt: null,
  };
}

/**
 * Bidirectional, conflict-aware synchronization with IntentFlow's existing /api/v1/memories backend.
 * Never uploads general browsing history; syncs only explicit saved/captured platform memories.
 */
export async function syncWithBackend(
  storage: StorageManager,
  fetchImpl: typeof fetch = fetch,
): Promise<SyncReport> {
  const settings = await storage.getSettings();
  if (!settings.cloudSyncEnabled) {
    return { ok: true, pushed: 0, pulled: 0, deleted: 0, conflicts: 0 };
  }

  const session = await ensureValidSession(settings, storage, fetchImpl);
  if (!session) {
    const msg = "Sign in to sync memories with your IntentFlow account.";
    await storage.saveSettings({ lastSyncError: msg });
    return { ok: false, pushed: 0, pulled: 0, deleted: 0, conflicts: 0, error: msg };
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.accessToken}`,
  };

  let memories = purgeExpiredMemories(await storage.getMemories());
  const tombstones = new Set(await storage.getTombstoneIds());
  let pushed = 0;
  let pulled = 0;
  let deleted = 0;
  let conflicts = 0;

  try {
    // 1. Push deletions first so deleted items are removed cleanly
    const nextMemories: LocalMemory[] = [];
    for (const memory of memories) {
      if (memory.pendingAction === "delete") {
        const targetId = memory.serverId ?? memory.id;
        const res = await fetchImpl(`${settings.apiBaseUrl}/api/v1/memories/${targetId}`, {
          method: "DELETE",
          headers,
        });
        if (res.status === 204 || res.status === 404) {
          tombstones.add(targetId);
          await storage.addTombstoneIds([targetId]);
          deleted++;
          continue; // Drop local tombstone once server deletion succeeds
        }
        nextMemories.push({
          ...memory,
          syncStatus: "error",
          syncError: `Delete sync failed (${res.status})`,
        });
        continue;
      }
      nextMemories.push(memory);
    }
    memories = nextMemories;

    // 2. Push creates and patches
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
            retentionDays: clampRetentionDays(m.retentionDays),
          }),
        });
        const body = (await res.json()) as { memory?: ServerMemoryRecord; error?: { message?: string } };
        if (res.ok && body.memory) {
          memories[i] = {
            ...fromServerRecord(body.memory),
            retentionDays: m.retentionDays,
          };
          pushed++;
        } else if (res.status === 409) {
          memories[i] = {
            ...m,
            syncStatus: "conflict",
            syncError: body.error?.message ?? "Conflict with existing server record.",
          };
          conflicts++;
        } else if (res.status === 403) {
          memories[i] = { ...m, syncStatus: "error", syncError: originDeniedMessage() };
        } else {
          memories[i] = {
            ...m,
            syncStatus: "error",
            syncError: body.error?.message ?? `Sync failed (${res.status})`,
          };
        }
      } else if (m.pendingAction === "patch") {
        const targetId = m.serverId ?? m.id;
        const patchBody: Record<string, unknown> = {
          enabled: m.enabled,
          term: m.term,
        };
        if (m.lastUsedAt) patchBody.lastUsed = true;
        if (m.serverUpdatedAt) patchBody.expectedUpdatedAt = m.serverUpdatedAt;

        const res = await fetchImpl(`${settings.apiBaseUrl}/api/v1/memories/${targetId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify(patchBody),
        });
        const body = (await res.json()) as { memory?: ServerMemoryRecord; error?: { message?: string } };
        if (res.ok && body.memory) {
          memories[i] = {
            ...fromServerRecord(body.memory),
            retentionDays: m.retentionDays,
          };
          pushed++;
        } else if (res.status === 409) {
          memories[i] = {
            ...m,
            syncStatus: "conflict",
            syncError: body.error?.message ?? "Modified on server since last sync.",
          };
          conflicts++;
        } else if (res.status === 404) {
          // Server deleted this record; drop local or keep as local-only? Respect server deletion if no term edit
          memories[i] = {
            ...m,
            serverId: null,
            serverUpdatedAt: null,
            pendingAction: "upsert",
            syncStatus: "pending",
          };
        } else if (res.status === 403) {
          memories[i] = { ...m, syncStatus: "error", syncError: originDeniedMessage() };
        } else {
          memories[i] = {
            ...m,
            syncStatus: "error",
            syncError: body.error?.message ?? `Patch failed (${res.status})`,
          };
        }
      }
    }

    // 3. Pull paginated server state
    const remoteRecords: ServerMemoryRecord[] = [];
    for (let offset = 0; ; ) {
      const res = await fetchImpl(
        `${settings.apiBaseUrl}/api/v1/memories?offset=${offset}&limit=100`,
        { method: "GET", headers },
      );
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(errBody.error?.message ?? `Failed to fetch server memories (${res.status})`);
      }
      const page = (await res.json()) as {
        memories: ServerMemoryRecord[];
        nextOffset: number | null;
      };
      remoteRecords.push(...page.memories);
      if (page.nextOffset === null) break;
      offset = page.nextOffset;
    }

    const remoteIds = new Set(remoteRecords.map(r => r.id));
    const localById = new Map<string, LocalMemory>();
    for (const m of memories) {
      localById.set(m.serverId ?? m.id, m);
    }

    // Remove tombstones that are confirmed absent from server
    const confirmedDeleted = [...tombstones].filter(id => !remoteIds.has(id));
    if (confirmedDeleted.length) {
      await storage.removeTombstoneIds(confirmedDeleted);
    }

    // Merge remote -> local
    const merged: LocalMemory[] = [];
    const handledIds = new Set<string>();

    for (const remote of remoteRecords) {
      if (tombstones.has(remote.id)) continue; // Never resurrect local deletion
      const local = localById.get(remote.id);
      if (!local) {
        merged.push(fromServerRecord(remote));
        handledIds.add(remote.id);
        pulled++;
      } else if (local.pendingAction) {
        // Local has pending changes or conflict
        if (local.serverUpdatedAt && remote.updated_at !== local.serverUpdatedAt) {
          merged.push({
            ...local,
            syncStatus: "conflict",
            syncError: "Changed both locally and on server.",
          });
          conflicts++;
        } else {
          merged.push(local);
        }
        handledIds.add(remote.id);
      } else {
        // Check if remote actually changed
        if (local.serverUpdatedAt !== remote.updated_at) {
          merged.push(fromServerRecord(remote));
          pulled++;
        } else {
          merged.push(local);
        }
        handledIds.add(remote.id);
      }
    }

    // Keep unsynced local-only / pending / conflicted records that weren't in remote list
    for (const m of memories) {
      const key = m.serverId ?? m.id;
      if (handledIds.has(key)) continue;
      if (m.pendingAction || m.syncStatus === "local" || m.syncStatus === "conflict" || m.syncStatus === "error") {
        merged.push(m);
      }
      // If it was previously synced without pending changes and is gone from remote, it was deleted remotely -> drop it.
    }

    await storage.saveMemories(merged);
    await storage.saveSettings({
      lastSyncAt: new Date().toISOString(),
      lastSyncError: conflicts ? `${conflicts} sync conflict(s) need review.` : null,
    });

    return { ok: true, pushed, pulled, deleted, conflicts };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed (offline or server unreachable).";
    await storage.saveMemories(memories);
    await storage.saveSettings({ lastSyncError: message });
    return { ok: false, pushed, pulled, deleted, conflicts, error: message };
  }
}
