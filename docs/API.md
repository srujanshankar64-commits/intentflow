# IntentFlow API v1

Base path: `/api/v1`. JSON responses use `version: "1"`. No successful response contains fabricated catalogue records. All API responses use `Cache-Control: no-store`. Input validation failures return 400. JSON writes require `Content-Type: application/json` and a body no larger than 8 KB.

Errors: `{ "version": "1", "error": { "code": "INVALID_INPUT", "message": "..." } }`. Expected statuses: 400 invalid input/JSON, 401 invalid/missing user, 403 rejected origin, 404 missing record, 413 body too large, 415 wrong content type, 429 rate limit, 502 invalid/provider AI response, 503 missing configuration/unavailable database, 504 AI timeout, 500 unexpected failure. Raw provider errors are not exposed.

## GET /search (public)

Parameters: `prefix` string up to 256 characters, default empty; `offset` nonnegative safe integer, default 0; `limit` integer 1–100, default 10. Unknown fields are rejected. Empty prefix returns all entries. Popularity descending, normalized text ascending, then ID ascending.

```ts
interface SearchEntry {
  id: string; text: string; normalizedText: string; popularity: number;
  category: 'shopping' | 'food' | 'music'; tags: string[];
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

Follow `nextOffset` until null to retrieve all matches. Total count is before pagination. A prefix walk counts the root and each successfully visited node; descendant traversal counts each node once. Entries examined counts terminal records actually collected. Duration includes traversal, record collection and ranking, but excludes fetching/building the index, pagination, JSON serialization and network transit. Count traversal is O(prefix length); returning and ranking all matches is output-sensitive, not constant time. Offset pages can shift if the catalogue updates between requests; snapshot pagination is future work.

## POST /benchmark (public)

Request: `{ "prefix": "cam", "size": 10000 }`. Sizes: 100, 1000, 10000, 50000. Both methods use an identical deterministic synthetic dataset and normalization/ranking semantics.

Response: `version`, normalized `prefix`, `datasetSize`, `totalMatches`, `equivalent`, `indexBuildMs`, `scan: { entriesExamined, durationMs }`, `trie: { nodesVisited, entriesExamined, durationMs }`, `entryExaminationsAvoided`, `entryExaminationReductionPercent`. Equivalence compares all ordered IDs; mismatch fails the request. Timings are single executions, include sorting, exclude dataset creation and verification, and are not a statistical performance guarantee. Node visits are not entry checks. Public hosting should add shared abuse limits before broad traffic.

## Authenticated APIs

Website: Supabase SSR cookies. Extension: `Authorization: Bearer <Supabase access token>`. `getUser` validates identity server-side. Missing Supabase configuration returns 503; missing/invalid identity returns 401 when configured. Never submit a user ID: it is derived from authentication. Database RLS is an independent ownership boundary. Writes from browser origins must match the app origin or an explicit extension allowlist entry. Server-to-server bearer calls may omit Origin.

### POST /ai/intent

Request `{ "query": "I need a phone with a great camera." }`, trimmed length 3–1000. Response `{ version, intent: { category, terms: string[] }, results: SearchEntry[], totalMatches, source }`. AI supplies 1–8 concepts, not records. Deterministic retrieval requires the category and all concepts to occur in a record's normalized text/tags. Missing configuration disables only AI. Requests time out after 12 seconds. A process-local limit allows 5 AI calls/user/minute across intent and synonyms; multi-instance durable quotas are a deployment prerequisite for scale.

### POST /synonyms

Request `{ "term": "headphones" }`, 1–80 characters. Gemini returns up to five validated candidates. Response 201 `{ version, suggestions: Suggestion[] }` or 200 with an empty array if no candidates. Stored fields: UUID `id`, `user_id`, `original_term`, `proposed_synonym`, `source`, `status`, `created_at`. Initial status is always `pending`.

### PATCH /synonyms/:id

Request `{ "status": "approved" | "rejected" }`. Owner-only. Response `{ version, suggestion }`. Prompt 1 records review only; no suggestion is automatically included in autocomplete. Prompt 2 will implement explicit reviewed expansion separately from strict prefix search.

### POST /events

Request `{ "prefix": "cam", "consent": true }`. Runs a new measured search and saves counts/time for the signed-in user. Does not store query text. Response 201 `{ "version": "1", "saved": true }`. Analytics displays the latest 100 saved measurements, not invented global usage.

### GET /memories

Parameters: `offset` 0–100000 (default 0), `limit` 1–100 (default 20). Owner-only; excludes expired rows, includes paused rows so the management UI can enable/delete them. Newest first, with ID as a secondary key.

```ts
interface MemoryRecord {
  id: string; user_id: string;
  category: 'shopping' | 'food' | 'music';
  source_platform: string; destination_platform: string;
  term: string; enabled: boolean;
  created_at: string; updated_at: string; last_used_at: string | null;
  expires_at: string; // ISO 8601 with timezone
}
interface MemoriesResponse {
  version: '1'; memories: MemoryRecord[]; total: number;
  offset: number; limit: number; nextOffset: number | null;
}
```

### POST /memories

```json
{"category":"shopping","sourcePlatform":"amazon","destinationPlatform":"flipkart","term":"camera phone","retentionDays":30,"enabled":true}
```

Term: trimmed 1–256 characters; retention 1–90 days (default 30); enabled defaults true. Source/destination must differ and belong to the category. Response 201 `{ version: "1", memory: MemoryRecord }`. Request casing is camelCase; stored response casing is snake_case and must remain stable.

### PATCH /memories/:id

Request `{ "enabled": false }`, no additional fields. Response `{ version: "1", memory: MemoryRecord }`. Missing or unowned record returns 404 without revealing another user's record.

### DELETE /memories/:id

Owner-only, idempotent 204 with no body, including when the row is absent/unowned. UUID input is validated. Deletion removes the row; no trash is maintained.

Runtime schemas `memorySchema`, `memoryResponseSchema`, and `memoriesResponseSchema` live in `src/lib/contracts.ts`. All memory success responses are parsed against them before emission. Preserve v1 field meanings when adding optional fields.
