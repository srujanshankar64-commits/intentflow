import { demoCatalogue } from "./catalogue";
import { normalize } from "./normalize";
import { rankEntries, Trie } from "./trie";
import type { SearchEntry } from "./types";

export function makeDataset(size: number): SearchEntry[] {
  if (![100, 1000, 10000, 50000].includes(size)) throw new Error("Unsupported dataset size");
  return Array.from({ length: size }, (_, i) => {
    const original = demoCatalogue[i % demoCatalogue.length];
    const text = `${original.text} ${String(Math.floor(i / demoCatalogue.length) + 1).padStart(5, "0")}`;
    return { ...original, id: String(i), text, normalizedText: normalize(text), popularity: (i * 7919) % 1000 };
  });
}
export function fullScan(entries: readonly SearchEntry[], prefix: string) {
  const start = performance.now();
  const normalized = normalize(prefix);
  let entriesExamined = 0;
  const matches: SearchEntry[] = [];
  for (const entry of entries) { entriesExamined++; if (entry.normalizedText.startsWith(normalized)) matches.push(entry); }
  rankEntries(matches);
  return { entries: matches, entriesExamined, durationMs: performance.now() - start };
}
export function runBenchmark(size: number, prefix: string) {
  const entries = makeDataset(size);
  const start = performance.now();
  const trie = new Trie(entries);
  const indexBuildMs = performance.now() - start;
  const scan = fullScan(entries, prefix);
  const indexed = trie.search(prefix);
  const equivalent = scan.entries.length === indexed.entries.length && scan.entries.every((entry, i) => entry.id === indexed.entries[i].id);
  if (!equivalent) throw new Error("Search algorithms returned different results");
  return {
    version: "1" as const, prefix: normalize(prefix), datasetSize: size, totalMatches: indexed.entries.length,
    equivalent, indexBuildMs,
    scan: { entriesExamined: scan.entriesExamined, durationMs: scan.durationMs },
    trie: { nodesVisited: indexed.nodesVisited, entriesExamined: indexed.entriesExamined, durationMs: indexed.durationMs },
    entryExaminationsAvoided: scan.entriesExamined - indexed.entriesExamined,
    entryExaminationReductionPercent: (1 - indexed.entriesExamined / scan.entriesExamined) * 100,
  };
}
export type BenchmarkResult = ReturnType<typeof runBenchmark>;
