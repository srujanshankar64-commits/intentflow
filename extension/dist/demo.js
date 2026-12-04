// extension/src/types.ts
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

// extension/src/memory-engine.ts
function cleanTerm(value) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

// extension/src/adapters.ts
function insertQueryWithoutSubmitting(input, query) {
  const cleaned = cleanTerm(query);
  if (!cleaned) return false;
  input.focus();
  const win = input.ownerDocument?.defaultView;
  const inputCtor = win?.HTMLInputElement ?? (typeof HTMLInputElement !== "undefined" ? HTMLInputElement : void 0);
  const descriptor = inputCtor ? Object.getOwnPropertyDescriptor(inputCtor.prototype, "value") : void 0;
  if (descriptor?.set) {
    descriptor.set.call(input, cleaned);
  } else {
    input.value = cleaned;
  }
  const EventCtor = win?.Event ?? Event;
  input.dispatchEvent(new EventCtor("input", { bubbles: true, composed: true }));
  input.dispatchEvent(new EventCtor("change", { bubbles: true, composed: true }));
  try {
    input.setSelectionRange(cleaned.length, cleaned.length);
  } catch {
  }
  return true;
}

// extension/src/demo.ts
var SITES = [
  { platform: "amazon", category: "shopping", placeholder: "Search Amazon (e.g. wireless headphones)\u2026" },
  { platform: "flipkart", category: "shopping", placeholder: "Search Flipkart\u2026" },
  { platform: "swiggy", category: "food", placeholder: "Search Swiggy (e.g. chicken biryani)\u2026" },
  { platform: "zomato", category: "food", placeholder: "Search Zomato\u2026" },
  { platform: "youtube-music", category: "music", placeholder: "Search YouTube Music (e.g. classical piano)\u2026" },
  { platform: "spotify", category: "music", placeholder: "Search Spotify\u2026" }
];
var grid = document.getElementById("demo-grid");
var cards = /* @__PURE__ */ new Map();
for (const site of SITES) {
  const card = document.createElement("section");
  card.className = "site-box";
  const head = document.createElement("div");
  head.className = "site-head";
  const title = document.createElement("strong");
  title.textContent = PLATFORM_LABELS[site.platform];
  const tag = document.createElement("span");
  tag.className = "site-tag";
  tag.textContent = CATEGORY_LABELS[site.category];
  head.append(title, tag);
  const form = document.createElement("form");
  form.className = "search-row";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = site.placeholder;
  input.maxLength = 256;
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "btn primary";
  submit.textContent = "Search";
  form.append(input, submit);
  const suggestions = document.createElement("div");
  suggestions.className = "suggestions";
  const status = document.createElement("p");
  status.className = "status-line";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const term = input.value.trim();
    if (!term) return;
    const res = await chrome.runtime.sendMessage({
      type: "CAPTURE_SEARCH",
      payload: { platform: site.platform, term, signal: "submit" }
    });
    status.textContent = res?.captured ? `Captured \u201C${term}\u201D for paired ${CATEGORY_LABELS[site.category]} platform.` : `Not captured (${res?.reason ?? "paused"}).`;
    await refreshAll();
  });
  card.append(head, form, suggestions, status);
  grid.append(card);
  cards.set(site.platform, { input, suggestions, status });
}
async function refreshAll() {
  for (const site of SITES) {
    const view = cards.get(site.platform);
    const res = await chrome.runtime.sendMessage({
      type: "GET_SUGGESTIONS",
      payload: { platform: site.platform }
    });
    view.suggestions.innerHTML = "";
    const list = res?.suggestions ?? [];
    if (!list.length) {
      const none = document.createElement("span");
      none.className = "muted";
      none.textContent = `No ${CATEGORY_LABELS[site.category].toLowerCase()} suggestions yet.`;
      view.suggestions.append(none);
      continue;
    }
    for (const memory of list) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = `Insert: ${memory.term}`;
      chip.addEventListener("click", async () => {
        insertQueryWithoutSubmitting(view.input, memory.term);
        view.status.textContent = `Inserted \u201C${memory.term}\u201D (did NOT auto-submit).`;
        await chrome.runtime.sendMessage({
          type: "MARK_MEMORY_USED",
          payload: { id: memory.id }
        });
      });
      view.suggestions.append(chip);
    }
  }
}
void refreshAll();
