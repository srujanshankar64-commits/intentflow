# IntentFlow API v1

Base path: `/api/v1`. JSON responses use `version: "1"`. No successful response contains fabricated catalogue records. All API responses use `Cache-Control: no-store`. Input validation failures return 400. JSON writes require `Content-Type: application/json` and a body no larger than 8 KB.

Errors: `{ "version": "1", "error": { "code": "INVALID_INPUT", "message": "..." } }`. Expected statuses: 400 invalid input/JSON, 401 invalid/missing user, 403 rejected origin, 404 missing record, 409 sync/mapping conflict, 413 body too large, 415 wrong content type, 422 unsupported local intent, 429 rate limit, 502 invalid/provider AI response, 503 missing configuration/unavailable database, 504 AI timeout, 500 unexpected failure. Raw provider errors are not exposed.

## GET /search (public)

Parameters: `prefix` string up to 256 characters, default empty; `offset` nonnegative safe integer, default 0; `limit` integer 1–100, default 10. Unknown fields are rejected. Empty prefix returns all entries. Popularity descending, normalized text ascending, then ID ascending.

```ts
interface SearchEntry {
  id: string; text: string; normalizedText: string; popularity: number;
  category: 'shopping' | 'food' | 'music'; tags: string[];
  priceInr?: number | null;
}
interface SearchResponse {
  version: '1'; prefix: string; results: SearchEntry[];
  totalMatches: number; returned: number; offset: number; limit: number;
  nextOffset: number | null;
  metadata: {
    method: 'trie'; source: 'demo' | 'supabase'; indexBuiltAt: string;
    datasetSize: number; nodesVisited: number; entriesExamined: number; durationMs: number;
  };
}
```

Follow `nextOffset` until null to retrieve all matches. Total count is before pagination. Strict prefix semantics are preserved independently from `/discover`.

## GET /discover (public or personal)

Category-aware word token matching, owner-approved synonym expansion (`personal=true`), adaptive selection-signal ranking (`personal=true`), and bounded Levenshtein typo suggestions (`corrections`) when zero matches occur.

Parameters: `prefix` (0–256 chars), `offset`, `limit` (1–100), optional `category` (`shopping` | `food` | `music`), `personal` (`true` | `false`, default `false`). Setting `personal=true` requires authentication and loads only the signed-in user's approved category-matched synonyms and 30-day selection signals.

## GET /config (public)

Returns public configuration status for the Chrome extension: `{ version: "1", supabaseConfigured, supabaseUrl, supabasePublishableKey, geminiConfigured, catalogueSource }`. Never exposes `GEMINI_API_KEY` or Supabase service-role credentials.

## POST /benchmark (public)

Request: `{ "prefix": "cam", "size": 10000 }`. Sizes: 100, 1000, 10000, 50000. Both methods use an identical deterministic synthetic dataset and normalization/ranking semantics.

Response: `version`, normalized `prefix`, `datasetSize`, `totalMatches`, `equivalent`, `indexBuildMs`, `scan: { entriesExamined, durationMs }`, `trie: { nodesVisited, entriesExamined, durationMs }`, `entryExaminationsAvoided`, `entryExaminationReductionPercent`. Equivalence compares all ordered IDs; mismatch fails the request.

## POST /ai/intent

Request `{ "query": "running shoes under ₹2,000" }`, trimmed length 3–1000.

When `GEMINI_API_KEY` and `GEMINI_MODEL` are configured server-side, requires authentication, enforces the per-user rate limit (5 AI calls/user/minute across intent and synonyms), and calls Gemini (`gemini` interpretation). When Gemini is not configured (or fails safely), falls back to deterministic `local-rules` covering shopping, food, and music with INR price ceilings, returning `{ version, intent: { category, terms, maxPriceInr }, results, totalMatches, source, interpretation, warning }`.

## Authenticated APIs

Website: Supabase SSR cookies. Extension: `Authorization: Bearer <Supabase access token>`. `getUser` validates identity server-side. Missing Supabase configuration returns 503; missing/invalid identity returns 401 when configured. Never submit a user ID: it is derived from authentication. Database RLS is an independent ownership boundary. Writes from browser origins must match the app origin or an explicit `EXTENSION_ORIGINS` allowlist entry (`chrome-extension://<32-char-id>`).

### POST /synonyms

Request `{ "term": "headphones", "category": "shopping", "synonym"?: "earphones" }`. When `synonym` is provided, creates a `manual` candidate; otherwise asks Gemini for up to five validated candidates. Initial status is always `pending`. Duplicate mappings return 409 `DUPLICATE_MAPPING`.

### PATCH /synonyms/:id

Request `{ "status"?: "approved" | "rejected" | "pending", "proposed_synonym"?: string, "category"?: "shopping" | "food" | "music" }`. Owner-only. Editing `proposed_synonym` or `category` returns the mapping to `pending`. Only `approved` mappings in the matching category affect `GET /discover?personal=true`.

### POST /events

Request `{ "prefix": "cam", "consent": true, "entryId"?: "<uuid>" }`. Records opt-in `search` or `selection` measurements (`query` is always `NULL`). Analytics displays the latest 100 saved measurements and 30-day aggregates from `intentflow_analytics()`.

### GET /memories

Parameters: `offset` 0–100000 (default 0), `limit` 1–100 (default 20), optional `category`, `destinationPlatform` (requires matching `category`), `prefix`, `enabled` (`true` | `false`). Owner-only; excludes expired rows, includes paused rows so management UIs and sync can inspect them.

```ts
interface MemoryRecord {
  id: string; user_id: string;
  category: 'shopping' | 'food' | 'music';
  source_platform: string; destination_platform: string;
  term: string; enabled: boolean;
  created_at: string; updated_at: string; last_used_at: string | null;
  expires_at: string; // ISO 8601 with timezone
}
```

### POST /memories

```json
{"category":"shopping","sourcePlatform":"amazon","destinationPlatform":"flipkart","term":"camera phone","retentionDays":30,"enabled":true,"clientId":"optional-uuid"}
```

Term: trimmed 1–256 characters; retention 1–90 days (default 30); enabled defaults true. Source/destination must differ and belong to the category. When `clientId` is supplied, identical retries return 200 idempotently and differing payloads return 409 `SYNC_CONFLICT`.

### PATCH /memories/:id

Request `{ "enabled"?: boolean, "term"?: string, "lastUsed"?: true, "expectedUpdatedAt"?: string }`. Owner-only. When `expectedUpdatedAt` is supplied and differs from the stored `updated_at`, returns 409 `SYNC_CONFLICT`.

### DELETE /memories/:id

Owner-only, idempotent 204 with no body, including when the row is absent/unowned. UUID input is validated.

Runtime schemas live in `src/lib/contracts.ts`.
