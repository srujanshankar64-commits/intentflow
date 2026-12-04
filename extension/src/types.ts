export type Category = "shopping" | "food" | "music";

export type Platform =
  | "amazon"
  | "flipkart"
  | "swiggy"
  | "zomato"
  | "youtube-music"
  | "spotify";

export const PLATFORM_GROUPS: Record<Category, readonly [Platform, Platform]> = {
  shopping: ["amazon", "flipkart"],
  food: ["swiggy", "zomato"],
  music: ["youtube-music", "spotify"],
} as const;

export const PLATFORM_LABELS: Record<Platform, string> = {
  amazon: "Amazon",
  flipkart: "Flipkart",
  swiggy: "Swiggy",
  zomato: "Zomato",
  "youtube-music": "YouTube Music",
  spotify: "Spotify",
};

export const CATEGORY_LABELS: Record<Category, string> = {
  shopping: "Shopping",
  food: "Food",
  music: "Music",
};

export type SyncStatus = "local" | "pending" | "synced" | "conflict" | "error";
export type PendingAction = "upsert" | "patch" | "delete";

export interface LocalMemory {
  id: string;
  category: Category;
  sourcePlatform: Platform;
  destinationPlatform: Platform;
  term: string;
  normalizedTerm: string;
  enabled: boolean;
  retentionDays: number;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  serverId: string | null;
  serverUpdatedAt: string | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  pendingAction: PendingAction | null;
  deletedAt: string | null;
}

export interface ExtensionSettings {
  captureEnabled: boolean;
  retentionDays: number;
  cloudSyncEnabled: boolean;
  apiBaseUrl: string;
  supabaseUrl: string;
  supabasePublishableKey: string;
  suggestionsEnabled: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

export interface ExtensionAuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch seconds
  userId: string;
  email: string;
}

export interface StorageStats {
  totalActive: number;
  totalDeletedPending: number;
  byCategory: Record<Category, number>;
  approxBytes: number;
  maxMemories: number;
  pendingSyncCount: number;
  conflictCount: number;
}

export type CaptureSignal = "submit" | "enter" | "button" | "url" | "manual";

export type ExtensionMessage =
  | {
      type: "CAPTURE_SEARCH";
      payload: {
        platform: Platform;
        term: string;
        signal: CaptureSignal;
      };
    }
  | {
      type: "GET_SUGGESTIONS";
      payload: {
        platform: Platform;
        prefix?: string;
      };
    }
  | {
      type: "MARK_MEMORY_USED";
      payload: {
        id: string;
      };
    }
  | {
      type: "GET_STATE";
    }
  | {
      type: "SET_CAPTURE_ENABLED";
      payload: { enabled: boolean };
    }
  | {
      type: "SET_SETTINGS";
      payload: Partial<Pick<ExtensionSettings, "retentionDays" | "cloudSyncEnabled" | "apiBaseUrl" | "supabaseUrl" | "supabasePublishableKey" | "suggestionsEnabled" | "captureEnabled">>;
    }
  | {
      type: "CREATE_MANUAL_MEMORY";
      payload: {
        category: Category;
        sourcePlatform: Platform;
        destinationPlatform: Platform;
        term: string;
        retentionDays?: number;
      };
    }
  | {
      type: "TOGGLE_MEMORY";
      payload: { id: string; enabled: boolean };
    }
  | {
      type: "DELETE_MEMORY";
      payload: { id: string };
    }
  | {
      type: "DELETE_CATEGORY";
      payload: { category: Category };
    }
  | {
      type: "CLEAR_ALL_MEMORIES";
    }
  | {
      type: "SYNC_NOW";
    }
  | {
      type: "AUTH_SIGN_IN";
      payload: { email: string; password: string };
    }
  | {
      type: "AUTH_SIGN_OUT";
    }
  | {
      type: "RESOLVE_CONFLICT";
      payload: { id: string; strategy: "keep-local" | "accept-server" };
    }
  | {
      type: "INSERT_SUGGESTION_INTO_TAB";
      payload: { term: string; memoryId: string };
    };
