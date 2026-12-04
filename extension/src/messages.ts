import type { Category, ExtensionMessage, Platform } from "./types";

const VALID_CATEGORIES = new Set<Category>(["shopping", "food", "music"]);
const VALID_PLATFORMS = new Set<Platform>([
  "amazon",
  "flipkart",
  "swiggy",
  "zomato",
  "youtube-music",
  "spotify",
]);
const VALID_SIGNALS = new Set(["submit", "enter", "button", "url", "manual"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validates all messages arriving in the background service worker.
 * Rejects malformed payloads or untrusted cross-extension origins.
 */
export function validateSender(senderId: string | undefined, ownExtensionId: string): boolean {
  return Boolean(senderId && ownExtensionId && senderId === ownExtensionId);
}

export function parseExtensionMessage(raw: unknown): ExtensionMessage | null {
  if (!isRecord(raw) || typeof raw.type !== "string") return null;
  const payload = isRecord(raw.payload) ? raw.payload : {};

  switch (raw.type) {
    case "CAPTURE_SEARCH": {
      const platform = payload.platform;
      const term = payload.term;
      const signal = payload.signal;
      if (
        typeof platform !== "string" ||
        !VALID_PLATFORMS.has(platform as Platform) ||
        typeof term !== "string" ||
        term.trim().length < 1 ||
        term.trim().length > 256 ||
        typeof signal !== "string" ||
        !VALID_SIGNALS.has(signal)
      ) {
        return null;
      }
      return {
        type: "CAPTURE_SEARCH",
        payload: {
          platform: platform as Platform,
          term,
          signal: signal as "submit" | "enter" | "button" | "url" | "manual",
        },
      };
    }

    case "GET_SUGGESTIONS": {
      const platform = payload.platform;
      if (typeof platform !== "string" || !VALID_PLATFORMS.has(platform as Platform)) return null;
      const prefix = typeof payload.prefix === "string" ? payload.prefix.slice(0, 256) : undefined;
      return { type: "GET_SUGGESTIONS", payload: { platform: platform as Platform, prefix } };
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
      const patch: Record<string, unknown> = {};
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
      if (
        typeof category !== "string" ||
        !VALID_CATEGORIES.has(category as Category) ||
        typeof sourcePlatform !== "string" ||
        !VALID_PLATFORMS.has(sourcePlatform as Platform) ||
        typeof destinationPlatform !== "string" ||
        !VALID_PLATFORMS.has(destinationPlatform as Platform) ||
        typeof term !== "string" ||
        term.trim().length < 1 ||
        term.trim().length > 256
      ) {
        return null;
      }
      return {
        type: "CREATE_MANUAL_MEMORY",
        payload: {
          category: category as Category,
          sourcePlatform: sourcePlatform as Platform,
          destinationPlatform: destinationPlatform as Platform,
          term,
          retentionDays: typeof retentionDays === "number" ? retentionDays : undefined,
        },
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
      if (typeof payload.category !== "string" || !VALID_CATEGORIES.has(payload.category as Category)) {
        return null;
      }
      return { type: "DELETE_CATEGORY", payload: { category: payload.category as Category } };
    }

    case "AUTH_SIGN_IN": {
      if (
        typeof payload.email !== "string" ||
        !payload.email.includes("@") ||
        typeof payload.password !== "string" ||
        payload.password.length < 8
      ) {
        return null;
      }
      return { type: "AUTH_SIGN_IN", payload: { email: payload.email.trim(), password: payload.password } };
    }

    case "RESOLVE_CONFLICT": {
      if (
        typeof payload.id !== "string" ||
        !UUID_RE.test(payload.id) ||
        (payload.strategy !== "keep-local" && payload.strategy !== "accept-server")
      ) {
        return null;
      }
      return { type: "RESOLVE_CONFLICT", payload: { id: payload.id, strategy: payload.strategy } };
    }

    case "INSERT_SUGGESTION_INTO_TAB": {
      if (
        typeof payload.term !== "string" ||
        !payload.term.trim() ||
        typeof payload.memoryId !== "string" ||
        !UUID_RE.test(payload.memoryId)
      ) {
        return null;
      }
      return {
        type: "INSERT_SUGGESTION_INTO_TAB",
        payload: { term: payload.term, memoryId: payload.memoryId },
      };
    }

    default:
      return null;
  }
}
