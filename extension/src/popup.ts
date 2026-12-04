import {
  CATEGORY_LABELS,
  PLATFORM_LABELS,
  type Category,
  type ExtensionSettings,
  type LocalMemory,
  type StorageStats,
} from "./types";

interface StateResponse {
  ok: boolean;
  settings: ExtensionSettings;
  stats: StorageStats;
  memories: LocalMemory[];
  session: { email: string; userId: string } | null;
}

const el = {
  statusPill: document.getElementById("status-pill")!,
  captureToggle: document.getElementById("capture-toggle") as HTMLInputElement,
  totalCount: document.getElementById("total-count")!,
  bytesCount: document.getElementById("bytes-count")!,
  syncText: document.getElementById("sync-text")!,
  catShopping: document.getElementById("cat-shopping")!,
  catFood: document.getElementById("cat-food")!,
  catMusic: document.getElementById("cat-music")!,
  filterCategory: document.getElementById("filter-category") as HTMLSelectElement,
  memoryList: document.getElementById("memory-list")!,
  feedback: document.getElementById("feedback")!,
  syncBtn: document.getElementById("sync-btn") as HTMLButtonElement,
  openManagerBtn: document.getElementById("open-manager") as HTMLButtonElement,
  openDashboardBtn: document.getElementById("open-dashboard") as HTMLButtonElement,
};

let currentState: StateResponse | null = null;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function setFeedback(text: string) {
  el.feedback.textContent = text;
}

function render() {
  if (!currentState) return;
  const { settings, stats, memories, session } = currentState;

  el.captureToggle.checked = settings.captureEnabled;
  el.statusPill.textContent = settings.captureEnabled ? "Active" : "Paused";
  el.statusPill.className = `pill ${settings.captureEnabled ? "active" : "paused"}`;

  el.totalCount.textContent = String(stats.totalActive);
  el.bytesCount.textContent = formatBytes(stats.approxBytes);
  el.catShopping.textContent = String(stats.byCategory.shopping);
  el.catFood.textContent = String(stats.byCategory.food);
  el.catMusic.textContent = String(stats.byCategory.music);

  if (settings.cloudSyncEnabled && session) {
    el.syncText.textContent = stats.pendingSyncCount
      ? `${session.email} (${stats.pendingSyncCount} pending)`
      : `Synced · ${session.email}`;
  } else if (settings.cloudSyncEnabled) {
    el.syncText.textContent = "Cloud sync enabled · Sign in via Settings";
  } else {
    el.syncText.textContent = "Local-first only";
  }

  const category = el.filterCategory.value as Category | "all";
  const visible = memories
    .filter(m => category === "all" || m.category === category)
    .slice(0, 8);

  el.memoryList.innerHTML = "";
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No saved memories in this view. Search on Amazon, Flipkart, Swiggy, Zomato, YouTube Music or Spotify.";
    el.memoryList.append(empty);
    return;
  }

  for (const memory of visible) {
    const row = document.createElement("article");
    row.className = "memory-item";

    const info = document.createElement("div");
    info.className = "memory-info";
    const term = document.createElement("strong");
    term.textContent = memory.term;
    const meta = document.createElement("small");
    meta.textContent = `${CATEGORY_LABELS[memory.category]} · ${PLATFORM_LABELS[memory.sourcePlatform]} → ${PLATFORM_LABELS[memory.destinationPlatform]}${memory.enabled ? "" : " · Paused"}`;
    info.append(term, meta);

    const actions = document.createElement("div");
    actions.className = "memory-actions";

    const insertBtn = document.createElement("button");
    insertBtn.type = "button";
    insertBtn.className = "mini-btn";
    insertBtn.textContent = "Insert";
    insertBtn.title = "Insert into active destination tab without submitting";
    insertBtn.addEventListener("click", async () => {
      const res = (await chrome.runtime.sendMessage({
        type: "INSERT_SUGGESTION_INTO_TAB",
        payload: { term: memory.term, memoryId: memory.id },
      })) as { ok?: boolean; error?: string };
      setFeedback(res?.ok ? `Inserted “${memory.term}”. Press Enter on the page when ready.` : (res?.error ?? "Open a compatible destination page first."));
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-btn danger";
    delBtn.textContent = "×";
    delBtn.title = "Delete memory";
    delBtn.addEventListener("click", async () => {
      await chrome.runtime.sendMessage({ type: "DELETE_MEMORY", payload: { id: memory.id } });
      await loadState();
    });

    actions.append(insertBtn, delBtn);
    row.append(info, actions);
    el.memoryList.append(row);
  }
}

async function loadState() {
  const res = (await chrome.runtime.sendMessage({ type: "GET_STATE" })) as StateResponse;
  if (res?.ok) {
    currentState = res;
    render();
  }
}

el.captureToggle.addEventListener("change", async () => {
  await chrome.runtime.sendMessage({
    type: "SET_CAPTURE_ENABLED",
    payload: { enabled: el.captureToggle.checked },
  });
  await loadState();
  setFeedback(el.captureToggle.checked ? "Search capture resumed." : "Search capture paused.");
});

el.filterCategory.addEventListener("change", () => render());

el.syncBtn.addEventListener("click", async () => {
  el.syncBtn.disabled = true;
  setFeedback("Syncing…");
  try {
    const res = (await chrome.runtime.sendMessage({ type: "SYNC_NOW" })) as {
      ok?: boolean;
      report?: { ok?: boolean; pushed: number; pulled: number; deleted: number; conflicts: number; error?: string };
    };
    if (res?.report?.ok) {
      setFeedback(`Synced: ${res.report.pushed} pushed, ${res.report.pulled} pulled, ${res.report.deleted} deleted.`);
    } else {
      setFeedback(res?.report?.error ?? "Enable Cloud Sync and sign in via Settings.");
    }
    await loadState();
  } finally {
    el.syncBtn.disabled = false;
  }
});

el.openManagerBtn.addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
});

el.openDashboardBtn.addEventListener("click", () => {
  const base = currentState?.settings.apiBaseUrl || "http://localhost:3000";
  void chrome.tabs.create({ url: `${base}/workspace/memory` });
});

void loadState();
