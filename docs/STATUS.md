# IntentFlow — Verification Status & Known Limitations

Date: 2026-12-04 IST

## Implemented Components

1. **IntentFlow Website & Search Intelligence Platform (`src/`)**
   - Responsive light landing page and eight-route dark workspace (`/workspace`, `/benchmark`, `/intent`, `/synonyms`, `/analytics`, `/developer`, `/memory`, `/settings`).
   - Real Trie autocomplete (`GET /api/v1/search`), full-scan vs. Trie benchmarks (`POST /api/v1/benchmark`), category-aware token + approved-synonym + adaptive ranking + bounded typo discovery (`GET /api/v1/discover`), opt-in metadata-only analytics (`POST /api/v1/events`), synonym review queue (`POST /api/v1/synonyms`, `PATCH /api/v1/synonyms/:id`), server-side Gemini intent with expanded shopping/food/music local-rules fallback (`POST /api/v1/ai/intent`), multi-endpoint API Playground, and owner-scoped Personal Memory CRUD with category filter, direction selector, edit conflict checks (`expectedUpdatedAt`), and idempotent `clientId` creation.
   - Public extension discovery endpoint (`GET /api/v1/config`, no secrets exposed).

2. **IntentFlow Chrome Extension (`extension/`)**
   - Manifest V3 extension loadable from `C:\Users\Shankar Pattar\OneDrive\Desktop\intentflow\extension`.
   - Local-first memory engine (`extension/src/memory-engine.ts`) with Unicode NFKC normalization, deduplication, strict category isolation (`shopping`, `food`, `music`), 1–90 day retention clamping, expiry cleanup, and bounded storage (`MAX_MEMORIES = 500`).
   - Six site-specific adapters (`extension/src/adapters.ts`) capturing completed searches (submit, Enter, search button, or 1.4s settled URL change — never raw keystrokes) and inserting remembered queries into destination inputs without ever auto-submitting.
   - Isolated Shadow DOM suggestion widget (`extension/src/content.ts`), Popup (`extension/popup.html`), Storage Manager & Settings (`extension/options.html`), and clearly-labelled Demo Mode simulator (`extension/demo.html`).
   - Optional Supabase Auth + `/api/v1/memories` bidirectional sync (`extension/src/sync.ts`) with offline queue, conflict detection, and deletion tombstones.

## Verification Results

### Automated Checks (`npm run extension:build && npm run check && npm run build`)
- `npm run extension:build`: Generated `extension/icons/icon{16,48,128}.png` and bundled `extension/dist/{background,content,popup,options,demo}.js`.
- `npm run lint` (`eslint .`): Passed with 0 errors.
- `npm run typecheck` (`tsc --noEmit`): Passed with 0 errors.
- `npm test` (33 Node tests across `tests/*.test.ts`): All 33 passed (Trie, benchmarks, contracts, Gemini boundary/rate limits, intelligence/synonyms/typo recovery/local intent, manifest V3 validation, 6 platform adapters, memory engine isolation/dedup/retention/eviction, message validation, non-submitting insertion, and offline/conflict/tombstone sync).
- `npm run build`: Production Next.js build succeeded cleanly.

### Live Server & Supabase Checks
- `node scripts/smoke.mjs` (31 HTTP checks against production `next start`): Passed with both `CATALOGUE_SOURCE=demo` and `CATALOGUE_SOURCE=supabase` (`lmfgdwiqmzrntpcgrixv`).
- `node scripts/verify-prompt2.mjs` (30 authenticated HTTP checks against live Supabase): Passed (`ai/intent` local rules, `discover` adaptive ranking + 5 selection events, `synonyms` create/approve/category-isolate/revoke/edit/reject, `discover` typo suggestions, `memories` idempotent `clientId`, category/destination/prefix filters, `expectedUpdatedAt` 409 conflict, `DELETE` 204, and `intentflow_analytics` RPC).

### Browser Verification
- **IntentFlow Website (`http://127.0.0.1:3099`)**: Verified in live browser across `/`, `/workspace` (Trie prefix search, category-filtered Discovery, typo recovery), `/workspace/benchmark`, `/workspace/intent` (local-rules food query), `/workspace/developer` (live `/api/v1/discover` 200 OK), and `/workspace/settings`.
- **External Platform Selector Classification**:
  - **Amazon (`amazon.in`)**: Accessible in browser; `input#twotabsearchtextbox` and `input[name="field-keywords"]` matched live DOM. Adapter implemented & URL/DOM logic unit-tested; unpacked Chrome extension runtime not loaded in automated browser.
  - **Flipkart (`flipkart.com`)**: Accessible in browser; `input[name="q"]` and `input[title*="Search for products" i]` matched live DOM. Adapter implemented & unit-tested; unpacked Chrome extension runtime not loaded in automated browser.
  - **Swiggy (`swiggy.com/search`)**: Accessible on `/search` (`input[placeholder*="Search for restaurant" i]` matched live DOM; homepage `/` uses a clickable trigger leading to `/search`). Adapter implemented & unit-tested; unpacked Chrome extension runtime not loaded in automated browser.
  - **Zomato (`zomato.com`)**: Implemented, partially browser-tested (`https://www.zomato.com/` rendered an app-download landing page with 0 `<input>` elements and `https://www.zomato.com/delivery` failed with `net::ERR_CONNECTION_CLOSED` in automated browser).
  - **YouTube Music (`music.youtube.com`)**: Accessible in browser; `ytmusic-search-box input` and `input[placeholder*="Search" i]` matched live DOM. Adapter implemented & unit-tested; unpacked Chrome extension runtime not loaded in automated browser.
  - **Spotify (`open.spotify.com/search`)**: Accessible in browser; `input[data-testid="search-input"]` and `input[placeholder*="What do you want to play" i]` matched live DOM. Adapter implemented & unit-tested; unpacked Chrome extension runtime not loaded in automated browser.

## Remaining Limitations

- **Gemini Live API**: `GEMINI_API_KEY` and `GEMINI_MODEL` are not configured in `.env.local`, so live Google Gemini calls were not executed (server-side validation/timeouts/rate-limits are covered by mocked unit tests; deterministic local rules remain active).
- **Unpacked Chrome Runtime**: The `chrome://extensions` Load unpacked lifecycle (`chrome.storage.local` + service worker + content script injection on live tabs) was verified via unit tests and bundled artifact checks rather than an interactive Chrome desktop session with the unpacked extension loaded.
- **Extension Cloud Sync Origin Allowlist**: `EXTENSION_ORIGINS` in `.env.local` defaults to empty; users enabling optional cloud sync must add their local `chrome-extension://<32-char-id>` origin to `EXTENSION_ORIGINS`.
- **Single-Instance AI Rate Limiter**: `enforceAiLimit` in `src/lib/ai/gemini.ts` is process-local.
