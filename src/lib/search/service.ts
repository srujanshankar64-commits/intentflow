import { normalize } from "./normalize";
import type { SearchResponse } from "./types";
import type { Trie } from "./trie";
export function searchIndex(trie: Trie, prefix: string, offset: number, limit: number, source: "demo" | "supabase", indexBuiltAt: string): SearchResponse {
  const found = trie.search(prefix);
  const results = found.entries.slice(offset, offset + limit);
  return { version: "1", prefix: normalize(prefix), results, totalMatches: found.entries.length, returned: results.length,
    offset, limit, nextOffset: offset + limit < found.entries.length ? offset + limit : null,
    metadata: { method: "trie", source, indexBuiltAt, datasetSize: trie.size, nodesVisited: found.nodesVisited, entriesExamined: found.entriesExamined, durationMs: found.durationMs },
  };
}
