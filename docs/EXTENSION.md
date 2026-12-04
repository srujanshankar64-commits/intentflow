# Prompt 3 extension contract

The extension is not built in Prompt 1. Use the stable [v1 APIs](API.md) and shared Zod schemas. Local-first storage is the primary store; authenticated server sync is optional and must be explicitly enabled. Do not upload general browsing history, page text, account details or unrelated URLs.

| Category | Compatible platforms |
| --- | --- |
| shopping | amazon, flipkart |
| food | swiggy, zomato |
| music | youtube-music, spotify |

Only apply an enabled, unexpired memory whose destination exactly matches the active platform and whose category matches that platform group. Never use an Amazon query in Spotify or food suggestions. `GET /memories` is a management list and deliberately includes paused rows; the extension must filter them. The database independently rejects invalid category/source/destination combinations.

Use POST to opt in to syncing an individual record; PATCH to pause/resume; DELETE to remove it. Default retention is 30 days, maximum 90. Follow pagination. ISO timestamps use explicit timezones. A stable server-generated UUID identifies each record. Prompt 3 must add idempotency/client IDs and conflict handling before automatic background sync; current POST is not an upsert and retries could duplicate records. Local deletions must synchronize intentionally; do not resurrect deleted records during a merge. Last-used recording is reserved, currently null until a later endpoint is implemented.

Authentication: complete a deliberate Supabase PKCE flow for the extension, keep short-lived access and refresh tokens in extension-controlled storage (never page context), refresh them using the auth client and send access tokens as Bearer headers. Never distribute Gemini keys or service-role keys. The extension session lifecycle and redirect URL setup are Prompt 3 work; the website does not mint extension tokens.

Configure the production server's `EXTENSION_ORIGINS` with exact installed extension origins. OPTIONS is implemented for `/search`, `/memories` and `/memories/:id`; no wildcard origin is returned. Authorization and Content-Type are permitted headers. Browser cookies are not used cross-origin. CORS is not authentication: a valid Supabase token and owner policies are required regardless of Origin.

The public `/search` response can power extension autocomplete. Preserve strict prefix semantics; deeper synonym or typo search should use a separate endpoint so Prompt 3 can tell exact matches from expanded matches.

Before a public release, implement durable request quotas, authenticated end-to-end extension tests, retention cleanup scheduling, local migration/versioning, synchronization conflict resolution and explicit capture controls. No platform integration or partnership is claimed.
