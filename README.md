# IntentFlow

AI-powered adaptive autocomplete, search intelligence, and cross-platform personal search memory.

IntentFlow combines two connected components:

1. **IntentFlow Search Intelligence Platform (`src/`)** — A Next.js App Router web application and `/api/v1` backend featuring a real Trie autocomplete engine, full-scan vs. Trie benchmarks, category-aware discovery, owner-approved synonym management, bounded typo suggestions, server-side Gemini intent retrieval with deterministic local fallback, opt-in search analytics, and Supabase-backed personal memory management.
2. **IntentFlow Chrome Extension (`extension/`)** — A Manifest V3 browser extension providing local-first personal search memory across **Shopping** (`Amazon ↔ Flipkart`), **Food** (`Swiggy ↔ Zomato`), and **Music** (`YouTube Music ↔ Spotify`) with strict category isolation, a Storage Manager, and optional Supabase cloud synchronization.

## Quick Start

### 1. Run the Website & Backend

```powershell
cd 'C:\Users\Shankar Pattar\OneDrive\Desktop\intentflow'
npm ci
# Only if .env.local does not exist:
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Configure private environment variables in `.env.local` (never commit `.env.local`):

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://lmfgdwiqmzrntpcgrixv.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key from Supabase API settings (not service-role) |
| `CATALOGUE_SOURCE` | `demo` for offline catalogue, `supabase` for live database |
| `GEMINI_API_KEY` | Optional server-only Google AI Studio key |
| `GEMINI_MODEL` | Optional Gemini model supporting JSON `generateContent` |
| `EXTENSION_ORIGINS` | Comma-separated exact `chrome-extension://<32-char-id>` origins for extension cloud sync |

### 2. Install the Chrome Extension (Load Unpacked)

1. Extension assets are pre-built in `extension/dist/` and `extension/icons/`. To rebuild from TypeScript source:
   ```powershell
   npm run extension:build
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select:
   `C:\Users\Shankar Pattar\OneDrive\Desktop\intentflow\extension`
5. Pin **IntentFlow** from the Chrome toolbar puzzle menu.

For full setup, demonstration steps, and cloud sync instructions, see [docs/EXTENSION.md](docs/EXTENSION.md).

## Commands & Documentation

```powershell
npm run extension:build  # Generate extension icons and bundle extension/dist/*.js
npm run check            # ESLint, strict TypeScript, and unit tests
npm run build            # Production Next.js build
npm run start            # Serve production build
node scripts/smoke.mjs   # Live HTTP smoke suite against running app
```

- [API v1 reference](docs/API.md)
- [Chrome Extension architecture & install guide](docs/EXTENSION.md)
- [Database setup and applied migrations](docs/DATABASE.md)
- [Verification status & known limitations](docs/STATUS.md)
