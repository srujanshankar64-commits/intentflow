import {
  CATEGORY_LABELS,
  PLATFORM_GROUPS,
  PLATFORM_LABELS,
  type Category,
  type ExtensionSettings,
  type LocalMemory,
  type Platform,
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
  statTotal: document.getElementById("stat-total")!,
  statBytes: document.getElementById("stat-bytes")!,
  statShopping: document.getElementById("stat-shopping")!,
  statFood: document.getElementById("stat-food")!,
  statMusic: document.getElementById("stat-music")!,
  statSync: document.getElementById("stat-sync")!,
  captureEnabled: document.getElementById("capture-enabled") as HTMLInputElement,
  suggestionsEnabled: document.getElementById("suggestions-enabled") as HTMLInputElement,
  retentionDays: document.getElementById("retention-days") as HTMLSelectElement,
  cloudSyncEnabled: document.getElementById("cloud-sync-enabled") as HTMLInputElement,
  apiBaseUrl: document.getElementById("api-base-url") as HTMLInputElement,
  supabaseUrl: document.getElementById("supabase-url") as HTMLInputElement,
  supabaseKey: document.getElementById("supabase-key") as HTMLInputElement,
  autoConnectBtn: document.getElementById("auto-connect-btn") as HTMLButtonElement,
  saveSettingsBtn: document.getElementById("save-settings-btn") as HTMLButtonElement,
  syncNowBtn: document.getElementById("sync-now-btn") as HTMLButtonElement,
  authStatus: document.getElementById("auth-status")!,
  authForm: document.getElementById("auth-form") as HTMLFormElement,
  authEmail: document.getElementById("auth-email") as HTMLInputElement,
  authPassword: document.getElementById("auth-password") as HTMLInputElement,
  signOutBtn: document.getElementById("sign-out-btn") as HTMLButtonElement,
  manualForm: document.getElementById("manual-form") as HTMLFormElement,
  manualCategory: document.getElementById("manual-category") as HTMLSelectElement,
  manualDirection: document.getElementById("manual-direction") as HTMLSelectElement,
  manualTerm: document.getElementById("manual-term") as HTMLInputElement,
  filterCategory: document.getElementById("filter-category") as HTMLSelectElement,
  filterQuery: document.getElementById("filter-query") as HTMLInputElement,
  clearCategoryBtn: document.getElementById("clear-category-btn") as HTMLButtonElement,
  clearAllBtn: document.getElementById("clear-all-btn") as HTMLButtonElement,
  memoryTableBody: document.getElementById("memory-table-body")!,
  statusBanner: document.getElementById("status-banner")!,
  extensionOrigin: document.getElementById("extension-origin")!,
};

let state: StateResponse | null = null;

function setBanner(msg: string, isError = false) {
  el.statusBanner.textContent = msg;
  el.statusBanner.className = `banner ${isError ? "error" : "info"}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function updateDirectionOptions() {
  const category = el.manualCategory.value as Category;
  const [a, b] = PLATFORM_GROUPS[category];
  el.manualDirection.innerHTML = "";
  const opt1 = document.createElement("option");
  opt1.value = `${a}|${b}`;
  opt1.textContent = `${PLATFORM_LABELS[a]} → ${PLATFORM_LABELS[b]}`;
  const opt2 = document.createElement("option");
  opt2.value = `${b}|${a}`;
  opt2.textContent = `${PLATFORM_LABELS[b]} → ${PLATFORM_LABELS[a]}`;
  el.manualDirection.append(opt1, opt2);
}

function render() {
  if (!state) return;
  const { settings, stats, memories, session } = state;

  el.statTotal.textContent = `${stats.totalActive} / ${stats.maxMemories}`;
  el.statBytes.textContent = formatBytes(stats.approxBytes);
  el.statShopping.textContent = String(stats.byCategory.shopping);
  el.statFood.textContent = String(stats.byCategory.food);
  el.statMusic.textContent = String(stats.byCategory.music);
  el.statSync.textContent = settings.cloudSyncEnabled
    ? session
      ? `${stats.pendingSyncCount} pending · ${stats.conflictCount} conflicts`
      : "Enabled (sign in)"
    : "Local-only";

  el.captureEnabled.checked = settings.captureEnabled;
  el.suggestionsEnabled.checked = settings.suggestionsEnabled;
  el.retentionDays.value = String(settings.retentionDays);
  el.cloudSyncEnabled.checked = settings.cloudSyncEnabled;
  el.apiBaseUrl.value = settings.apiBaseUrl;
  el.supabaseUrl.value = settings.supabaseUrl;
  el.supabaseKey.value = settings.supabasePublishableKey;

  if (session) {
    el.authStatus.textContent = `Signed in as ${session.email}${settings.lastSyncAt ? ` · Last sync ${new Date(settings.lastSyncAt).toLocaleTimeString()}` : ""}${settings.lastSyncError ? ` · ${settings.lastSyncError}` : ""}`;
    el.authForm.style.display = "none";
    el.signOutBtn.style.display = "inline-flex";
  } else {
    el.authStatus.textContent = "Not signed in. Local-first capture and suggestions work offline without an account.";
    el.authForm.style.display = "grid";
    el.signOutBtn.style.display = "none";
  }

  const categoryFilter = el.filterCategory.value as Category | "all";
  const queryFilter = el.filterQuery.value.trim().toLowerCase();
  const filtered = memories.filter(m => {
    if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
    if (queryFilter && !m.term.toLowerCase().includes(queryFilter)) return false;
    return true;
  });

  el.memoryTableBody.innerHTML = "";
  if (!filtered.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.className = "empty-cell";
    td.textContent = "No memories match the current filter.";
    tr.append(td);
    el.memoryTableBody.append(tr);
    return;
  }

  for (const m of filtered) {
    const tr = document.createElement("tr");

    const tdTerm = document.createElement("td");
    tdTerm.textContent = m.term;

    const tdCategory = document.createElement("td");
    tdCategory.textContent = CATEGORY_LABELS[m.category];

    const tdFlow = document.createElement("td");
    tdFlow.textContent = `${PLATFORM_LABELS[m.sourcePlatform]} → ${PLATFORM_LABELS[m.destinationPlatform]}`;

    const tdStatus = document.createElement("td");
    tdStatus.textContent = `${m.enabled ? "Enabled" : "Paused"} · ${m.syncStatus}`;
    if (m.syncError) tdStatus.title = m.syncError;

    const tdExpires = document.createElement("td");
    tdExpires.textContent = new Date(m.expiresAt).toISOString().slice(0, 10);

    const tdActions = document.createElement("td");
    tdActions.className = "row-actions";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn subtle";
    toggleBtn.textContent = m.enabled ? "Pause" : "Resume";
    toggleBtn.addEventListener("click", async () => {
      await chrome.runtime.sendMessage({
        type: "TOGGLE_MEMORY",
        payload: { id: m.id, enabled: !m.enabled },
      });
      await loadState();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      await chrome.runtime.sendMessage({ type: "DELETE_MEMORY", payload: { id: m.id } });
      await loadState();
      setBanner(`Deleted “${m.term}”.`);
    });

    tdActions.append(toggleBtn, delBtn);

    if (m.syncStatus === "conflict") {
      const keepLocalBtn = document.createElement("button");
      keepLocalBtn.type = "button";
      keepLocalBtn.className = "btn subtle";
      keepLocalBtn.textContent = "Keep local";
      keepLocalBtn.addEventListener("click", async () => {
        await chrome.runtime.sendMessage({
          type: "RESOLVE_CONFLICT",
          payload: { id: m.id, strategy: "keep-local" },
        });
        await loadState();
      });

      const acceptServerBtn = document.createElement("button");
      acceptServerBtn.type = "button";
      acceptServerBtn.className = "btn subtle";
      acceptServerBtn.textContent = "Accept server";
      acceptServerBtn.addEventListener("click", async () => {
        await chrome.runtime.sendMessage({
          type: "RESOLVE_CONFLICT",
          payload: { id: m.id, strategy: "accept-server" },
        });
        await loadState();
      });
      tdActions.append(keepLocalBtn, acceptServerBtn);
    }

    tr.append(tdTerm, tdCategory, tdFlow, tdStatus, tdExpires, tdActions);
    el.memoryTableBody.append(tr);
  }
}

async function loadState() {
  const res = (await chrome.runtime.sendMessage({ type: "GET_STATE" })) as StateResponse;
  if (res?.ok) {
    state = res;
    render();
  }
}

el.manualCategory.addEventListener("change", updateDirectionOptions);
el.filterCategory.addEventListener("change", render);
el.filterQuery.addEventListener("input", render);

el.saveSettingsBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({
    type: "SET_SETTINGS",
    payload: {
      captureEnabled: el.captureEnabled.checked,
      suggestionsEnabled: el.suggestionsEnabled.checked,
      retentionDays: Number(el.retentionDays.value),
      cloudSyncEnabled: el.cloudSyncEnabled.checked,
      apiBaseUrl: el.apiBaseUrl.value,
      supabaseUrl: el.supabaseUrl.value,
      supabasePublishableKey: el.supabaseKey.value,
    },
  });
  await loadState();
  setBanner("Settings saved.");
});

el.autoConnectBtn.addEventListener("click", async () => {
  const base = el.apiBaseUrl.value.trim().replace(/\/+$/, "") || "http://localhost:3000";
  try {
    const res = await fetch(`${base}/api/v1/config`);
    const data = (await res.json()) as { supabaseUrl?: string; supabasePublishableKey?: string; error?: { message?: string } };
    if (!res.ok || !data.supabaseUrl || !data.supabasePublishableKey) {
      setBanner(data.error?.message ?? "Backend did not return Supabase public config.", true);
      return;
    }
    el.supabaseUrl.value = data.supabaseUrl;
    el.supabaseKey.value = data.supabasePublishableKey;
    await chrome.runtime.sendMessage({
      type: "SET_SETTINGS",
      payload: {
        apiBaseUrl: base,
        supabaseUrl: data.supabaseUrl,
        supabasePublishableKey: data.supabasePublishableKey,
      },
    });
    await loadState();
    setBanner("Loaded public Supabase configuration from IntentFlow server.");
  } catch {
    setBanner(`Could not reach ${base}/api/v1/config. Ensure the IntentFlow server is running.`, true);
  }
});

el.authForm.addEventListener("submit", async e => {
  e.preventDefault();
  await chrome.runtime.sendMessage({
    type: "SET_SETTINGS",
    payload: {
      apiBaseUrl: el.apiBaseUrl.value,
      supabaseUrl: el.supabaseUrl.value,
      supabasePublishableKey: el.supabaseKey.value,
    },
  });
  const res = (await chrome.runtime.sendMessage({
    type: "AUTH_SIGN_IN",
    payload: { email: el.authEmail.value, password: el.authPassword.value },
  })) as { ok?: boolean; error?: string };
  if (res?.ok) {
    el.authPassword.value = "";
    setBanner("Signed in and synchronized with your IntentFlow account.");
    await loadState();
  } else {
    setBanner(res?.error ?? "Sign-in failed.", true);
  }
});

el.signOutBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "AUTH_SIGN_OUT" });
  await loadState();
  setBanner("Signed out. Local memories remain on this device.");
});

el.syncNowBtn.addEventListener("click", async () => {
  const res = (await chrome.runtime.sendMessage({ type: "SYNC_NOW" })) as {
    ok?: boolean;
    report?: { ok?: boolean; pushed: number; pulled: number; deleted: number; conflicts: number; error?: string };
  };
  await loadState();
  if (res?.report?.ok) {
    setBanner(`Sync complete: ${res.report.pushed} pushed, ${res.report.pulled} pulled, ${res.report.deleted} deleted, ${res.report.conflicts} conflicts.`);
  } else {
    setBanner(res?.report?.error ?? "Sync failed.", true);
  }
});

el.manualForm.addEventListener("submit", async e => {
  e.preventDefault();
  const [sourcePlatform, destinationPlatform] = el.manualDirection.value.split("|") as [Platform, Platform];
  const res = (await chrome.runtime.sendMessage({
    type: "CREATE_MANUAL_MEMORY",
    payload: {
      category: el.manualCategory.value as Category,
      sourcePlatform,
      destinationPlatform,
      term: el.manualTerm.value,
      retentionDays: Number(el.retentionDays.value),
    },
  })) as { ok?: boolean; error?: string };
  if (res?.ok) {
    el.manualTerm.value = "";
    setBanner("Memory saved locally.");
    await loadState();
  } else {
    setBanner(res?.error ?? "Could not save memory.", true);
  }
});

el.clearCategoryBtn.addEventListener("click", async () => {
  const cat = el.filterCategory.value;
  if (cat === "all") {
    setBanner("Select a specific category in the filter dropdown first.", true);
    return;
  }
  await chrome.runtime.sendMessage({ type: "DELETE_CATEGORY", payload: { category: cat } });
  await loadState();
  setBanner(`Cleared all ${CATEGORY_LABELS[cat as Category]} memories.`);
});

el.clearAllBtn.addEventListener("click", async () => {
  if (!window.confirm("Clear all local IntentFlow memories?")) return;
  await chrome.runtime.sendMessage({ type: "CLEAR_ALL_MEMORIES" });
  await loadState();
  setBanner("All memories cleared.");
});

if (typeof chrome !== "undefined" && chrome.runtime?.id) {
  el.extensionOrigin.textContent = `chrome-extension://${chrome.runtime.id}`;
}
updateDirectionOptions();
void loadState();
