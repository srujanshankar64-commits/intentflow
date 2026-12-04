import { parseExtensionMessage, validateSender } from "./messages";
import {
  clearAllMemories,
  computeStorageStats,
  deleteMemoriesByCategory,
  deleteMemory,
  getSuggestionsForPlatform,
  markMemoryUsed,
  purgeExpiredMemories,
  setMemoryEnabled,
  upsertMemory,
} from "./memory-engine";
import { StorageManager } from "./storage";
import { signInWithSupabase, syncWithBackend } from "./sync";

const storage = new StorageManager();
const CLEANUP_ALARM = "intentflow-cleanup";
const SYNC_ALARM = "intentflow-sync";

function registerAlarms() {
  try {
    chrome.alarms.create(CLEANUP_ALARM, { periodInMinutes: 60 });
    chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 5 });
  } catch {
    // Ignore in environments without alarms API
  }
}

async function runCleanup() {
  const current = await storage.getMemories();
  const cleaned = purgeExpiredMemories(current);
  if (cleaned.length !== current.length) {
    await storage.saveMemories(cleaned);
  }
}

export async function handleExtensionMessage(rawMessage: unknown) {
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
        storage.getSession(),
      ]);
      const activeMemories = memories.filter(m => !m.deletedAt);
      const stats = computeStorageStats(memories, approxBytes);
      return {
        ok: true,
        settings,
        stats,
        memories: activeMemories,
        session: session ? { email: session.email, userId: session.userId } : null,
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
        cloudSyncEnabled: settings.cloudSyncEnabled,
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
        message.payload.prefix ?? "",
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
        cloudSyncEnabled: settings.cloudSyncEnabled,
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
        settings.cloudSyncEnabled,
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
        settings.cloudSyncEnabled,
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
          message.payload.password,
        );
        await storage.saveSession(session);
        const nextSettings = await storage.saveSettings({
          cloudSyncEnabled: true,
          lastSyncError: null,
        });
        const report = await syncWithBackend(storage);
        return { ok: true, session: { email: session.email, userId: session.userId }, settings: nextSettings, report };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Authentication failed.",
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
      const target = memories.find(m => m.id === message.payload.id);
      if (!target) return { ok: false, error: "Memory not found." };

      if (message.payload.strategy === "keep-local") {
        const updated = memories.map(m =>
          m.id === target.id
            ? {
                ...m,
                serverUpdatedAt: null,
                pendingAction: (m.serverId ? "patch" : "upsert") as "patch" | "upsert",
                syncStatus: "pending" as const,
                syncError: null,
              }
            : m,
        );
        await storage.saveMemories(updated);
      } else {
        // Accept server: clear pending action so pull overwrites it cleanly
        const updated = memories.map(m =>
          m.id === target.id
            ? { ...m, serverUpdatedAt: null, pendingAction: null, syncStatus: "synced" as const, syncError: null }
            : m,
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
          payload: message.payload,
        });
        return res;
      } catch {
        return {
          ok: false,
          error: "Open a compatible destination page (e.g., Flipkart, Zomato, Spotify) to insert.",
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

  chrome.alarms?.onAlarm.addListener(alarm => {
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
    void handleExtensionMessage(message)
      .then(sendResponse)
      .catch(err =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Extension error.",
        }),
      );
    return true; // Keep message channel open for async response
  });
}
