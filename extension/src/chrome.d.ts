// Minimal strict Chrome MV3 runtime type declarations for IntentFlow extension.
// Keeps the repository dependency-free without requiring @types/chrome.

interface ChromeStorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
  getBytesInUse?(keys?: string | string[] | null): Promise<number>;
}

interface ChromeMessageSender {
  id?: string;
  url?: string;
  tab?: { id?: number; url?: string };
}

interface ChromeEvent<T extends (...args: never[]) => unknown> {
  addListener(callback: T): void;
  removeListener(callback: T): void;
}

interface ChromeAlarm {
  name: string;
  scheduledTime: number;
  periodInMinutes?: number;
}

interface ChromeTab {
  id?: number;
  url?: string;
  active?: boolean;
}

declare const chrome: {
  runtime: {
    id: string;
    lastError?: { message?: string };
    getManifest(): { version: string; name: string };
    getURL(path: string): string;
    sendMessage<T = unknown>(message: unknown): Promise<T>;
    openOptionsPage(): Promise<void>;
    onMessage: ChromeEvent<
      (
        message: unknown,
        sender: ChromeMessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean | void
    >;
    onInstalled: ChromeEvent<(details: { reason: string }) => void>;
    onStartup: ChromeEvent<() => void>;
  };
  storage: {
    local: ChromeStorageArea;
    onChanged: ChromeEvent<
      (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void
    >;
  };
  alarms: {
    create(name: string, alarmInfo: { delayInMinutes?: number; periodInMinutes?: number }): Promise<void> | void;
    onAlarm: ChromeEvent<(alarm: ChromeAlarm) => void>;
  };
  tabs: {
    query(queryInfo: { active?: boolean; currentWindow?: boolean }): Promise<ChromeTab[]>;
    sendMessage<T = unknown>(tabId: number, message: unknown): Promise<T>;
    create(createProperties: { url: string }): Promise<ChromeTab>;
  };
};
