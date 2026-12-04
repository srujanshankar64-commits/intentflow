import { insertQueryWithoutSubmitting } from "./adapters";
import { CATEGORY_LABELS, PLATFORM_LABELS, type Category, type LocalMemory, type Platform } from "./types";

const SITES: { platform: Platform; category: Category; placeholder: string }[] = [
  { platform: "amazon", category: "shopping", placeholder: "Search Amazon (e.g. wireless headphones)…" },
  { platform: "flipkart", category: "shopping", placeholder: "Search Flipkart…" },
  { platform: "swiggy", category: "food", placeholder: "Search Swiggy (e.g. chicken biryani)…" },
  { platform: "zomato", category: "food", placeholder: "Search Zomato…" },
  { platform: "youtube-music", category: "music", placeholder: "Search YouTube Music (e.g. classical piano)…" },
  { platform: "spotify", category: "music", placeholder: "Search Spotify…" },
];

const grid = document.getElementById("demo-grid")!;
const cards = new Map<Platform, { input: HTMLInputElement; suggestions: HTMLDivElement; status: HTMLParagraphElement }>();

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

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const term = input.value.trim();
    if (!term) return;
    const res = (await chrome.runtime.sendMessage({
      type: "CAPTURE_SEARCH",
      payload: { platform: site.platform, term, signal: "submit" },
    })) as { ok?: boolean; captured?: boolean; reason?: string };
    status.textContent = res?.captured
      ? `Captured “${term}” for paired ${CATEGORY_LABELS[site.category]} platform.`
      : `Not captured (${res?.reason ?? "paused"}).`;
    await refreshAll();
  });

  card.append(head, form, suggestions, status);
  grid.append(card);
  cards.set(site.platform, { input, suggestions, status });
}

async function refreshAll() {
  for (const site of SITES) {
    const view = cards.get(site.platform)!;
    const res = (await chrome.runtime.sendMessage({
      type: "GET_SUGGESTIONS",
      payload: { platform: site.platform },
    })) as { ok?: boolean; suggestions?: LocalMemory[] };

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
        view.status.textContent = `Inserted “${memory.term}” (did NOT auto-submit).`;
        await chrome.runtime.sendMessage({
          type: "MARK_MEMORY_USED",
          payload: { id: memory.id },
        });
      });
      view.suggestions.append(chip);
    }
  }
}

void refreshAll();
