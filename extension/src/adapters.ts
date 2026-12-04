import { categoryForPlatform, cleanTerm, pairedPlatform } from "./memory-engine";
import type { Category, Platform } from "./types";

export interface PlatformAdapter {
  platform: Platform;
  category: Category;
  pairedPlatform: Platform;
  hostnames: readonly string[];
  inputSelectors: readonly string[];
  submitButtonSelectors: readonly string[];
  extractQueryFromUrl(url: URL): string | null;
}

function queryParam(url: URL, names: readonly string[]): string | null {
  for (const name of names) {
    const raw = url.searchParams.get(name);
    if (raw) {
      const cleaned = cleanTerm(raw);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

export const PLATFORM_ADAPTERS: readonly PlatformAdapter[] = [
  {
    platform: "amazon",
    category: "shopping",
    pairedPlatform: "flipkart",
    hostnames: ["www.amazon.in", "amazon.in", "www.amazon.com", "amazon.com"],
    inputSelectors: [
      "input#twotabsearchtextbox",
      "input[name='field-keywords']",
      "form[name='site-search'] input[type='text']",
      "input[type='search']",
    ],
    submitButtonSelectors: [
      "input#nav-search-submit-button",
      "form#nav-search-bar-form button[type='submit']",
      "form[name='site-search'] button[type='submit']",
    ],
    extractQueryFromUrl(url) {
      if (url.pathname.startsWith("/s") || url.searchParams.has("k") || url.searchParams.has("field-keywords")) {
        return queryParam(url, ["k", "field-keywords"]);
      }
      return null;
    },
  },
  {
    platform: "flipkart",
    category: "shopping",
    pairedPlatform: "amazon",
    hostnames: ["www.flipkart.com", "flipkart.com"],
    inputSelectors: [
      "input[name='q']",
      "input[title*='Search for products' i]",
      "input[placeholder*='Search for Products' i]",
      "form[action='/search'] input[type='text']",
    ],
    submitButtonSelectors: [
      "form[action='/search'] button[type='submit']",
      "button[type='submit'][aria-label*='Search' i]",
      "button._2iLD__",
    ],
    extractQueryFromUrl(url) {
      if (url.pathname.startsWith("/search") || url.searchParams.has("q")) {
        return queryParam(url, ["q"]);
      }
      return null;
    },
  },
  {
    platform: "swiggy",
    category: "food",
    pairedPlatform: "zomato",
    hostnames: ["www.swiggy.com", "swiggy.com"],
    inputSelectors: [
      "input[placeholder*='Search for restaurants and food' i]",
      "input[placeholder*='Search for restaurant' i]",
      "input[data-testid*='search' i]",
      "input[type='text'][placeholder*='Search' i]",
    ],
    submitButtonSelectors: [
      "button[type='submit']",
      "button[aria-label*='Search' i]",
    ],
    extractQueryFromUrl(url) {
      if (url.pathname.startsWith("/search") || url.searchParams.has("query") || url.searchParams.has("q")) {
        return queryParam(url, ["query", "q"]);
      }
      return null;
    },
  },
  {
    platform: "zomato",
    category: "food",
    pairedPlatform: "swiggy",
    hostnames: ["www.zomato.com", "zomato.com"],
    inputSelectors: [
      "input[placeholder*='Search for restaurant' i]",
      "input[placeholder*='Search for cuisine' i]",
      "input[aria-label*='Search' i]",
      "input[placeholder*='Search' i]",
    ],
    submitButtonSelectors: [
      "button[type='submit']",
      "button[aria-label*='Search' i]",
    ],
    extractQueryFromUrl(url) {
      if (url.searchParams.has("q") || url.searchParams.has("query")) {
        return queryParam(url, ["q", "query"]);
      }
      return null;
    },
  },
  {
    platform: "youtube-music",
    category: "music",
    pairedPlatform: "spotify",
    hostnames: ["music.youtube.com"],
    inputSelectors: [
      "ytmusic-search-box input#input",
      "ytmusic-search-box input",
      "input[aria-label='Search']",
      "input[placeholder*='Search songs' i]",
    ],
    submitButtonSelectors: [
      "ytmusic-search-box #search-icon",
      "ytmusic-search-box button[aria-label*='Search' i]",
      "button[aria-label='Search']",
    ],
    extractQueryFromUrl(url) {
      if (url.pathname.startsWith("/search")) {
        return queryParam(url, ["q"]);
      }
      return null;
    },
  },
  {
    platform: "spotify",
    category: "music",
    pairedPlatform: "youtube-music",
    hostnames: ["open.spotify.com"],
    inputSelectors: [
      "input[data-testid='search-input']",
      "input[placeholder*='What do you want to play' i]",
      "form[role='search'] input",
      "input[type='search']",
    ],
    submitButtonSelectors: [
      "form[role='search'] button[type='submit']",
      "button[data-testid='search-button']",
    ],
    extractQueryFromUrl(url) {
      if (url.pathname.startsWith("/search/")) {
        const segment = url.pathname.slice("/search/".length).split("/")[0];
        if (!segment) return null;
        try {
          const decoded = cleanTerm(decodeURIComponent(segment));
          return decoded || null;
        } catch {
          return null;
        }
      }
      return queryParam(url, ["q", "query"]);
    },
  },
];

export function getAdapterForUrl(urlString: string): PlatformAdapter | null {
  try {
    const url = new URL(urlString);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    return (
      PLATFORM_ADAPTERS.find(adapter =>
        adapter.hostnames.some(allowed => host === allowed),
      ) ?? null
    );
  } catch {
    return null;
  }
}

export function getAdapterByPlatform(platform: Platform): PlatformAdapter {
  const found = PLATFORM_ADAPTERS.find(a => a.platform === platform);
  if (!found) {
    return {
      platform,
      category: categoryForPlatform(platform),
      pairedPlatform: pairedPlatform(platform),
      hostnames: [],
      inputSelectors: ["input[type='search']", "input[type='text']"],
      submitButtonSelectors: ["button[type='submit']"],
      extractQueryFromUrl: () => null,
    };
  }
  return found;
}

function isElementVisible(el: Element): boolean {
  const htmlEl = el as HTMLElement;
  if (typeof htmlEl.getBoundingClientRect !== "function") return true;
  const rect = htmlEl.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0;
}

export function findSearchInput(
  adapter: PlatformAdapter,
  doc: Document,
): HTMLInputElement | null {
  for (const selector of adapter.inputSelectors) {
    const candidates = Array.from(doc.querySelectorAll(selector));
    for (const candidate of candidates) {
      if (candidate instanceof HTMLInputElement && !candidate.disabled && isElementVisible(candidate)) {
        return candidate;
      }
    }
  }

  // Fallback for open Shadow DOM components such as ytmusic-search-box
  if (adapter.platform === "youtube-music") {
    const host = doc.querySelector("ytmusic-search-box");
    const shadow = host?.shadowRoot;
    if (shadow) {
      const inner = shadow.querySelector("input#input, input");
      if (inner instanceof HTMLInputElement && !inner.disabled) {
        return inner;
      }
    }
  }

  return null;
}

/**
 * Inserts a remembered search query into a destination input without ever submitting.
 * Uses native property setter + input/change events so controlled frameworks (React/Polymer)
 * update their internal state cleanly.
 */
export function insertQueryWithoutSubmitting(
  input: HTMLInputElement,
  query: string,
): boolean {
  const cleaned = cleanTerm(query);
  if (!cleaned) return false;

  input.focus();
  const win = input.ownerDocument?.defaultView;
  const inputCtor = win?.HTMLInputElement ?? (typeof HTMLInputElement !== "undefined" ? HTMLInputElement : undefined);
  const descriptor = inputCtor ? Object.getOwnPropertyDescriptor(inputCtor.prototype, "value") : undefined;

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
    // Ignore selection errors on unsupported input types
  }
  return true;
}
