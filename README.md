# IntentFlow

AI-powered adaptive autocomplete and cross-platform personal search memory.

Prompt 1 delivers a Next.js App Router application with a light marketing site, dark workspace, real Trie autocomplete, measured full-scan/Trie benchmarks, Supabase ownership controls, server-side Gemini boundaries and extension-ready memory APIs. No Chrome extension is included.

## Run the existing checkout

```powershell
cd 'C:\Users\Shankar Pattar\OneDrive\Desktop\intentflow'
npm ci
# Only if .env.local does not exist:
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. The current checkout has an ignored `.env.local` configured with this project's public Supabase URL and publishable key. No service-role key is required. Gemini credentials have not been supplied.

For a fresh environment, configure the following privately:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://lmfgdwiqmzrntpcgrixv.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key from Supabase API settings; not a service-role key |
| `CATALOGUE_SOURCE` | `demo` for offline catalogue, `supabase` for live database |
| `GEMINI_API_KEY` | Server-only Google AI Studio key; optional for deterministic search |
| `GEMINI_MODEL` | A currently available Gemini model supporting generateContent JSON output |
| `EXTENSION_ORIGINS` | Comma-separated exact `chrome-extension://<32-character-id>` origins; empty by default |

Never commit `.env.local`. Set Supabase Auth Site URL to your app origin, enable email/password authentication, and confirm email before signing in. Production hosting and custom SMTP are not configured by this milestone. Sign-up confirmation is followed by an explicit sign-in; account recovery is future work.

## Architecture

- `src/app`: routes, server-rendered pages, API handlers and auth actions.
- `src/components`: focused interactive forms and reusable UI.
- `src/lib/search`: independent Trie, normalization, ranking, benchmark and intent retrieval.
- `src/lib/db`: server-only catalogue and authenticated Supabase clients. A 30-second process-local index cache rebuilds from every catalogue page; database failures never silently switch to demo data.
- `src/lib/ai`: server-only Gemini HTTP adapter, output validation, timeout and error mapping.
- `src/lib/contracts.ts`: shared Zod request and memory response schemas.
- `supabase`: migration, repeatable seed, rollback-only ownership tests.

The public catalogue uses the publishable key under RLS. Private operations use a verified user token/cookie and RLS, never privileged service credentials. The UI never receives Gemini secrets. Public search works without authentication or AI. Normalization is Unicode NFKC, collapsed whitespace and lowercase; deterministic ties use text then ID.

## Commands and documentation

```powershell
npm run check      # lint, strict TypeScript, 19 tests
npm run build      # production build
npm run start      # serve the production build
node scripts/smoke.mjs # 29 HTTP checks; requires running app with seeded Supabase
```

- [API reference](docs/API.md)
- [Extension contract](docs/EXTENSION.md)
- [Database setup and applied migration](docs/DATABASE.md)
- [Verification and remaining work](docs/STATUS.md)

Implementation references: [Next.js](https://nextjs.org/docs/app), [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [Gemini generateContent](https://ai.google.dev/api/generate-content).
