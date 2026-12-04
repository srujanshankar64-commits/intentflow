export type Category = "shopping" | "food" | "music";
export interface SearchEntry {
  id: string;
  text: string;
  normalizedText: string;
  popularity: number;
  category: Category;
  tags: string[];
  priceInr?: number | null;
}
export interface SearchMetrics {
  nodesVisited: number;
  entriesExamined: number;
  durationMs: number;
}
export interface SearchResponse {
  version: "1";
  prefix: string;
  results: SearchEntry[];
  totalMatches: number;
  returned: number;
  offset: number;
  limit: number;
  nextOffset: number | null;
  metadata: SearchMetrics & { method: "trie"; source: "demo" | "supabase"; indexBuiltAt: string; datasetSize: number };
}
