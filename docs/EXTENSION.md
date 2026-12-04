# IntentFlow Chrome Extension (Manifest V3)

Location: `extension/`

Loadable unpacked directory: `C:\Users\Shankar Pattar\OneDrive\Desktop\intentflow\extension`

## Overview

IntentFlow's Manifest V3 Chrome extension provides a **local-first personal search memory** that captures completed searches on compatible platforms and surfaces category-isolated suggestions on the paired destination platform.

| Category | Source ↔ Destination |
| --- | --- |
| `shopping` | `amazon` (`amazon.in`, `amazon.com`) ↔ `flipkart` (`flipkart.com`) |
| `food` | `swiggy` (`swiggy.com`) ↔ `zomato` (`zomato.com`) |
| `music` | `youtube-music` (`music.youtube.com`) ↔ `spotify` (`open.spotify.com`) |

## Architecture

- `extension/manifest.json`: MV3 manifest with narrow `host_permissions`, least-privilege permissions (`storage`, `alarms`), and content script matches limited strictly to the six supported platforms.
- `extension/src/memory-engine.ts`: Local-first memory lifecycle — Unicode NFKC normalization, duplicate detection, strict category isolation, retention clamping (1–90 days, default 30), expiry purge, and bounded eviction (`MAX_MEMORIES = 500`).
- `extension/src/adapters.ts`: Six site-specific adapters with defensive input/submit selectors, URL query extraction (including Spotify `/search/<query>` paths), and framework-safe non-submitting insertion (`insertQueryWithoutSubmitting`).
- `extension/src/content.ts`: Captures only completed searches (form submit, Enter key, search button click, or settled URL change after 1.4 s debounce — never raw keystrokes). Renders an isolated Shadow DOM suggestion widget on destination platforms and never auto-submits. Cleans up listeners, observers, and timers on unload.
- `extension/src/background.ts`: Service worker validating sender IDs and message schemas (`extension/src/messages.ts`), managing `chrome.storage.local`, running periodic `chrome.alarms` cleanup and sync retries.
- `extension/src/sync.ts`: Optional Supabase Auth (`password` + `refresh_token` grants) and `/api/v1/memories` bidirectional sync with offline queue, idempotent `clientId` creates, `expectedUpdatedAt` 409 conflict detection, and deletion tombstones (preventing resurrection of deleted records).
- `extension/popup.html` / `extension/src/popup.ts`: Quick status, pause/resume capture toggle, category counts, storage usage, recent memories with one-click insert/delete, and links to Storage Manager and Web Dashboard.
- `extension/options.html` / `extension/src/options.ts`: Full Storage Manager (byte usage, per-category counts, search/filter, individual/category/all deletion, pause/resume, retention selector, conflict resolution, and optional Supabase sign-in).
- `extension/demo.html` / `extension/src/demo.ts`: Clearly labelled Demo Mode simulator for testing all six flows locally inside the extension without claiming live external site coverage.

## Build and Installation in Chrome

1. Build the extension bundles and icons (pre-built in `extension/dist/` and `extension/icons/`):
   ```powershell
   npm run extension:build
   ```
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select:
   `C:\Users\Shankar Pattar\OneDrive\Desktop\intentflow\extension`
5. (Optional Cloud Sync) Open the extension's **Storage Manager & Settings** (`options.html`), copy the displayed `Extension Origin` (`chrome-extension://<32-char-id>`), add it to `.env.local` as:
   ```env
   EXTENSION_ORIGINS=chrome-extension://<32-char-id>
   ```
   Restart the Next.js server, click **Load config from backend** in Extension Settings, and sign in with your Supabase account.

## Security & Privacy Guarantees

- No `<all_urls>` permission; no `"tabs"` or `"history"` permissions; no remotely hosted code.
- No hardcoded Supabase publishable keys, service-role keys, or Gemini API keys in extension source.
- Never collects passwords, payment details, private messages, or unrelated browsing content.
- Cloud sync is strictly opt-in; all local features work offline without signing in.
- No encryption-at-rest beyond Chrome's local profile storage and HTTPS/TLS transport to Supabase/IntentFlow is claimed.
