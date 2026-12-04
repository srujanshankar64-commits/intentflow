// extension/src/types.ts
var PLATFORM_GROUPS = {
  shopping: ["amazon", "flipkart"],
  food: ["swiggy", "zomato"],
  music: ["youtube-music", "spotify"]
};
var PLATFORM_LABELS = {
  amazon: "Amazon",
  flipkart: "Flipkart",
  swiggy: "Swiggy",
  zomato: "Zomato",
  "youtube-music": "YouTube Music",
  spotify: "Spotify"
};
var CATEGORY_LABELS = {
  shopping: "Shopping",
  food: "Food",
  music: "Music"
};

// extension/src/options.ts
var el = {
  statTotal: document.getElementById("stat-total"),
  statBytes: document.getElementById("stat-bytes"),
  statShopping: document.getElementById("stat-shopping"),
  statFood: document.getElementById("stat-food"),
  statMusic: document.getElementById("stat-music"),
  statSync: document.getElementById("stat-sync"),
  captureEnabled: document.getElementById("capture-enabled"),
  suggestionsEnabled: document.getElementById("suggestions-enabled"),
  retentionDays: document.getElementById("retention-days"),
  cloudSyncEnabled: document.getElementById("cloud-sync-enabled"),
  apiBaseUrl: document.getElementById("api-base-url"),
  supabaseUrl: document.getElementById("supabase-url"),
  supabaseKey: document.getElementById("supabase-key"),
  autoConnectBtn: document.getElementById("auto-connect-btn"),
  saveSettingsBtn: document.getElementById("save-settings-btn"),
  syncNowBtn: document.getElementById("sync-now-btn"),
  authStatus: document.getElementById("auth-status"),
  authForm: document.getElementById("auth-form"),
  authEmail: document.getElementById("auth-email"),
  authPassword: document.getElementById("auth-password"),
  signOutBtn: document.getElementById("sign-out-btn"),
  manualForm: document.getElementById("manual-form"),
  manualCategory: document.getElementById("manual-category"),
  manualDirection: document.getElementById("manual-direction"),
  manualTerm: document.getElementById("manual-term"),
  filterCategory: document.getElementById("filter-category"),
  filterQuery: document.getElementById("filter-query"),
  clearCategoryBtn: document.getElementById("clear-category-btn"),
  clearAllBtn: document.getElementById("clear-all-btn"),
  memoryTableBody: document.getElementById("memory-table-body"),
  statusBanner: document.getElementById("status-banner"),
  extensionOrigin: document.getElementById("extension-origin")
};
var state = null;
function setBanner(msg, isError = false) {
  el.statusBanner.textContent = msg;
  el.statusBanner.className = `banner ${isError ? "error" : "info"}`;
}
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
function updateDirectionOptions() {
  const category = el.manualCategory.value;
  const [a, b] = PLATFORM_GROUPS[category];
  el.manualDirection.innerHTML = "";
  const opt1 = document.createElement("option");
  opt1.value = `${a}|${b}`;
  opt1.textContent = `${PLATFORM_LABELS[a]} \u2192 ${PLATFORM_LABELS[b]}`;
  const opt2 = document.createElement("option");
  opt2.value = `${b}|${a}`;
  opt2.textContent = `${PLATFORM_LABELS[b]} \u2192 ${PLATFORM_LABELS[a]}`;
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
  el.statSync.textContent = settings.cloudSyncEnabled ? session ? `${stats.pendingSyncCount} pending \xB7 ${stats.conflictCount} conflicts` : "Enabled (sign in)" : "Local-only";
  el.captureEnabled.checked = settings.captureEnabled;
  el.suggestionsEnabled.checked = settings.suggestionsEnabled;
  el.retentionDays.value = String(settings.retentionDays);
  el.cloudSyncEnabled.checked = settings.cloudSyncEnabled;
  el.apiBaseUrl.value = settings.apiBaseUrl;
  el.supabaseUrl.value = settings.supabaseUrl;
  el.supabaseKey.value = settings.supabasePublishableKey;
  if (session) {
    el.authStatus.textContent = `Signed in as ${session.email}${settings.lastSyncAt ? ` \xB7 Last sync ${new Date(settings.lastSyncAt).toLocaleTimeString()}` : ""}${settings.lastSyncError ? ` \xB7 ${settings.lastSyncError}` : ""}`;
    el.authForm.style.display = "none";
    el.signOutBtn.style.display = "inline-flex";
  } else {
    el.authStatus.textContent = "Not signed in. Local-first capture and suggestions work offline without an account.";
    el.authForm.style.display = "grid";
    el.signOutBtn.style.display = "none";
  }
  const categoryFilter = el.filterCategory.value;
  const queryFilter = el.filterQuery.value.trim().toLowerCase();
  const filtered = memories.filter((m) => {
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
    tdFlow.textContent = `${PLATFORM_LABELS[m.sourcePlatform]} \u2192 ${PLATFORM_LABELS[m.destinationPlatform]}`;
    const tdStatus = document.createElement("td");
    tdStatus.textContent = `${m.enabled ? "Enabled" : "Paused"} \xB7 ${m.syncStatus}`;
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
        payload: { id: m.id, enabled: !m.enabled }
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
      setBanner(`Deleted \u201C${m.term}\u201D.`);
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
          payload: { id: m.id, strategy: "keep-local" }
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
          payload: { id: m.id, strategy: "accept-server" }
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
  const res = await chrome.runtime.sendMessage({ type: "GET_STATE" });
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
      supabasePublishableKey: el.supabaseKey.value
    }
  });
  await loadState();
  setBanner("Settings saved.");
});
el.autoConnectBtn.addEventListener("click", async () => {
  const base = el.apiBaseUrl.value.trim().replace(/\/+$/, "") || "http://localhost:3000";
  try {
    const res = await fetch(`${base}/api/v1/config`);
    const data = await res.json();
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
        supabasePublishableKey: data.supabasePublishableKey
      }
    });
    await loadState();
    setBanner("Loaded public Supabase configuration from IntentFlow server.");
  } catch {
    setBanner(`Could not reach ${base}/api/v1/config. Ensure the IntentFlow server is running.`, true);
  }
});
el.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  await chrome.runtime.sendMessage({
    type: "SET_SETTINGS",
    payload: {
      apiBaseUrl: el.apiBaseUrl.value,
      supabaseUrl: el.supabaseUrl.value,
      supabasePublishableKey: el.supabaseKey.value
    }
  });
  const res = await chrome.runtime.sendMessage({
    type: "AUTH_SIGN_IN",
    payload: { email: el.authEmail.value, password: el.authPassword.value }
  });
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
  const res = await chrome.runtime.sendMessage({ type: "SYNC_NOW" });
  await loadState();
  if (res?.report?.ok) {
    setBanner(`Sync complete: ${res.report.pushed} pushed, ${res.report.pulled} pulled, ${res.report.deleted} deleted, ${res.report.conflicts} conflicts.`);
  } else {
    setBanner(res?.report?.error ?? "Sync failed.", true);
  }
});
el.manualForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const [sourcePlatform, destinationPlatform] = el.manualDirection.value.split("|");
  const res = await chrome.runtime.sendMessage({
    type: "CREATE_MANUAL_MEMORY",
    payload: {
      category: el.manualCategory.value,
      sourcePlatform,
      destinationPlatform,
      term: el.manualTerm.value,
      retentionDays: Number(el.retentionDays.value)
    }
  });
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
  setBanner(`Cleared all ${CATEGORY_LABELS[cat]} memories.`);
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
