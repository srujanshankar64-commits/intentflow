import {
  findSearchInput,
  getAdapterForUrl,
  insertQueryWithoutSubmitting,
  type PlatformAdapter,
} from "./adapters";
import { cleanTerm } from "./memory-engine";
import { CATEGORY_LABELS, PLATFORM_LABELS, type CaptureSignal, type LocalMemory } from "./types";

const HOST_ID = "intentflow-extension-root";
const URL_SETTLE_MS = 1400;

interface ContentController {
  cleanup(): void;
}

function createSuggestionWidget(
  adapter: PlatformAdapter,
  onInsert: (memory: LocalMemory) => void,
  onDismiss: () => void,
) {
  let host = document.getElementById(HOST_ID);
  if (host) host.remove();

  host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483646;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    .card {
      width: 310px;
      background: #101722;
      color: #e8edf7;
      border: 1px solid #2d3d56;
      border-radius: 12px;
      box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45);
      overflow: hidden;
      font-size: 13px;
      line-height: 1.45;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 11px 14px;
      background: #0c121c;
      border-bottom: 1px solid #222d3f;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 7px;
      font-weight: 600;
      font-size: 13px;
      color: #e8edf7;
    }
    .mark {
      color: #5281fa;
      font-size: 15px;
    }
    .meta {
      font-size: 11px;
      color: #8ea1bd;
      padding: 8px 14px 4px;
    }
    .close {
      background: transparent;
      border: 1px solid #2b3b54;
      color: #9aa8bc;
      border-radius: 6px;
      width: 24px;
      height: 24px;
      cursor: pointer;
      font-size: 13px;
      line-height: 1;
    }
    .close:hover {
      background: #1b2a46;
      color: #ffffff;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 6px 14px 12px;
      max-height: 220px;
      overflow-y: auto;
    }
    .item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      text-align: left;
      background: #141e2c;
      border: 1px solid #2b3b54;
      border-radius: 8px;
      padding: 8px 10px;
      color: #e8edf7;
      cursor: pointer;
      font: inherit;
    }
    .item:hover, .item:focus-visible {
      background: #1b2c46;
      border-color: #5281fa;
      outline: none;
    }
    .term {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 500;
    }
    .action {
      font-size: 11px;
      color: #8fb0ff;
      flex-shrink: 0;
      font-weight: 600;
    }
    .footer {
      padding: 8px 14px 10px;
      border-top: 1px solid #222d3f;
      background: #0e1520;
      color: #8ea1bd;
      font-size: 11px;
    }
    .status {
      color: #9ad8bd;
    }
  `;

  const card = document.createElement("section");
  card.className = "card";
  card.setAttribute("aria-label", "IntentFlow remembered searches");

  const header = document.createElement("div");
  header.className = "header";
  const brand = document.createElement("div");
  brand.className = "brand";
  const mark = document.createElement("span");
  mark.className = "mark";
  mark.textContent = "▰";
  const title = document.createElement("span");
  title.textContent = `IntentFlow · ${CATEGORY_LABELS[adapter.category]}`;
  brand.append(mark, title);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "close";
  closeBtn.setAttribute("aria-label", "Dismiss IntentFlow suggestions");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => onDismiss());
  header.append(brand, closeBtn);

  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = `Remembered from ${PLATFORM_LABELS[adapter.pairedPlatform]} · Click to fill search box`;

  const list = document.createElement("div");
  list.className = "list";

  const footer = document.createElement("div");
  footer.className = "footer";
  footer.textContent = "Manual search only · Never auto-submits";

  card.append(header, meta, list, footer);
  shadow.append(style, card);

  function render(suggestions: LocalMemory[], statusText?: string) {
    if (!suggestions.length) {
      if (host && host.isConnected) host.remove();
      return;
    }
    list.innerHTML = "";
    for (const memory of suggestions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "item";
      const termSpan = document.createElement("span");
      termSpan.className = "term";
      termSpan.textContent = memory.term;
      const actionSpan = document.createElement("span");
      actionSpan.className = "action";
      actionSpan.textContent = "Insert";
      btn.append(termSpan, actionSpan);
      btn.addEventListener("click", () => onInsert(memory));
      list.append(btn);
    }
    if (statusText) {
      footer.className = "footer status";
      footer.textContent = statusText;
    } else {
      footer.className = "footer";
      footer.textContent = "Manual search only · Never auto-submits";
    }
    if (host && !host.isConnected && document.body) {
      document.body.appendChild(host);
    }
  }

  function destroy() {
    host?.remove();
  }

  return { render, destroy };
}

export function initContentScript(adapter: PlatformAdapter): ContentController {
  let disposed = false;
  let dismissed = false;
  let lastCaptured = "";
  let lastUrl = window.location.href;
  let urlTimer: number | null = null;
  let mutateTimer: number | null = null;
  let currentSuggestions: LocalMemory[] = [];
  let statusNotice = "";

  const widget = createSuggestionWidget(
    adapter,
    memory => {
      const input = findSearchInput(adapter, document);
      if (!input) {
        statusNotice = "Search box not found on this view. Open search and try again.";
        widget.render(currentSuggestions, statusNotice);
        return;
      }
      const inserted = insertQueryWithoutSubmitting(input, memory.term);
      if (inserted) {
        statusNotice = `Inserted “${memory.term}” — press Enter when ready`;
        widget.render(currentSuggestions, statusNotice);
        void chrome.runtime.sendMessage({
          type: "MARK_MEMORY_USED",
          payload: { id: memory.id },
        });
      }
    },
    () => {
      dismissed = true;
      widget.destroy();
    },
  );

  async function captureTerm(rawTerm: string, signal: CaptureSignal) {
    if (disposed) return;
    const cleaned = cleanTerm(rawTerm);
    if (cleaned.length < 2 || cleaned.length > 256) return;
    if (cleaned.toLowerCase() === lastCaptured.toLowerCase()) return;
    lastCaptured = cleaned;

    try {
      await chrome.runtime.sendMessage({
        type: "CAPTURE_SEARCH",
        payload: { platform: adapter.platform, term: cleaned, signal },
      });
    } catch {
      // Extension context may be invalidated during reload
    }
  }

  async function refreshSuggestions(prefix = "") {
    if (disposed || dismissed) return;
    try {
      const res = (await chrome.runtime.sendMessage({
        type: "GET_SUGGESTIONS",
        payload: { platform: adapter.platform, prefix },
      })) as { ok?: boolean; suggestions?: LocalMemory[] } | undefined;

      if (disposed || dismissed || !res?.ok) return;
      currentSuggestions = res.suggestions ?? [];
      widget.render(currentSuggestions, statusNotice);
    } catch {
      // Ignore transient messaging errors
    }
  }

  function scheduleUrlCapture() {
    if (urlTimer !== null) window.clearTimeout(urlTimer);
    urlTimer = window.setTimeout(() => {
      if (disposed) return;
      try {
        const extracted = adapter.extractQueryFromUrl(new URL(window.location.href));
        if (extracted) {
          void captureTerm(extracted, "url");
        }
      } catch {
        // Ignore malformed URLs
      }
    }, URL_SETTLE_MS);
  }

  const onSubmit = (event: Event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const input = findSearchInput(adapter, document);
    if (input && form.contains(input) && input.value.trim()) {
      void captureTerm(input.value, "submit");
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.isComposing) return;
    const target = event.target;
    const input = findSearchInput(adapter, document);
    if (input && target === input && input.value.trim()) {
      void captureTerm(input.value, "enter");
    }
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const matchedSubmit = adapter.submitButtonSelectors.some(sel => Boolean(target.closest(sel)));
    if (!matchedSubmit) return;
    const input = findSearchInput(adapter, document);
    if (input && input.value.trim()) {
      void captureTerm(input.value, "button");
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const input = findSearchInput(adapter, document);
    if (input && event.target === input && !dismissed) {
      void refreshSuggestions(input.value);
    }
  };

  const onUrlMaybeChanged = () => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      scheduleUrlCapture();
      void refreshSuggestions();
    }
  };

  document.addEventListener("submit", onSubmit, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("focusin", onFocusIn, true);
  window.addEventListener("popstate", onUrlMaybeChanged);
  window.addEventListener("hashchange", onUrlMaybeChanged);

  const urlInterval = window.setInterval(onUrlMaybeChanged, 1000);

  const observer = new MutationObserver(() => {
    if (mutateTimer !== null) return;
    mutateTimer = window.setTimeout(() => {
      mutateTimer = null;
      if (!dismissed && currentSuggestions.length) {
        widget.render(currentSuggestions, statusNotice);
      }
    }, 500);
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  const onStorageChanged = (
    changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
    areaName: string,
  ) => {
    if (areaName === "local" && changes.intentflow_memories_v1 && !dismissed) {
      void refreshSuggestions();
    }
  };
  chrome.storage?.onChanged?.addListener(onStorageChanged);

  const onRuntimeMessage = (
    message: unknown,
    _sender: unknown,
    sendResponse: (response?: unknown) => void,
  ) => {
    if (!message || typeof message !== "object") return false;
    const msg = message as { type?: string; payload?: { term?: string; memoryId?: string } };
    if (msg.type === "APPLY_SUGGESTION" && msg.payload?.term) {
      const input = findSearchInput(adapter, document);
      if (!input) {
        sendResponse({ ok: false, error: "Search input not found on this page." });
        return false;
      }
      const ok = insertQueryWithoutSubmitting(input, msg.payload.term);
      if (ok && msg.payload.memoryId) {
        statusNotice = `Inserted “${msg.payload.term}” — press Enter when ready`;
        dismissed = false;
        void refreshSuggestions();
        void chrome.runtime.sendMessage({
          type: "MARK_MEMORY_USED",
          payload: { id: msg.payload.memoryId },
        });
      }
      sendResponse({ ok });
      return false;
    }
    return false;
  };
  chrome.runtime?.onMessage?.addListener(onRuntimeMessage);

  // Initial URL check (settled) and initial suggestions
  scheduleUrlCapture();
  void refreshSuggestions();

  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (urlTimer !== null) window.clearTimeout(urlTimer);
    if (mutateTimer !== null) window.clearTimeout(mutateTimer);
    window.clearInterval(urlInterval);
    observer.disconnect();
    document.removeEventListener("submit", onSubmit, true);
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("focusin", onFocusIn, true);
    window.removeEventListener("popstate", onUrlMaybeChanged);
    window.removeEventListener("hashchange", onUrlMaybeChanged);
    chrome.storage?.onChanged?.removeListener(onStorageChanged);
    chrome.runtime?.onMessage?.removeListener(onRuntimeMessage);
    widget.destroy();
  }

  window.addEventListener("pagehide", cleanup);

  return { cleanup };
}

if (typeof window !== "undefined" && typeof chrome !== "undefined" && chrome.runtime?.id) {
  const adapter = getAdapterForUrl(window.location.href);
  if (adapter) {
    initContentScript(adapter);
  }
}
