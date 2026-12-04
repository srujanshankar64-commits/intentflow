import { normalize } from "./normalize";
import type { SearchEntry } from "./types";

class Node {
  children = new Map<string, Node>();
  entries = new Map<string, SearchEntry>();
  count = 0;
}
export function rankEntries(entries: SearchEntry[]): SearchEntry[] {
  const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
  return entries.sort((a, b) => b.popularity - a.popularity || compare(a.normalizedText, b.normalizedText) || compare(a.id, b.id));
}
/** Terminal nodes retain entries; no array scan or cached descendant result lists. */
export class Trie {
  private root = new Node();
  private byId = new Map<string, SearchEntry>();
  constructor(entries: readonly SearchEntry[] = []) { this.rebuild(entries); }
  get size() { return this.byId.size; }
  insert(entry: SearchEntry): boolean {
    const text = normalize(entry.text);
    if (!entry.id || !text || text.length > 256 || !Number.isFinite(entry.popularity) || entry.popularity < 0) return false;
    // IDs are upserts; distinct IDs with identical labels remain distinct records.
    this.remove(entry.id);
    const stored = { ...entry, normalizedText: text, tags: [...entry.tags] };
    this.byId.set(entry.id, stored);
    let node = this.root;
    node.count++;
    for (const character of text) {
      if (!node.children.has(character)) node.children.set(character, new Node());
      node = node.children.get(character)!;
      node.count++;
    }
    node.entries.set(entry.id, stored);
    return true;
  }
  remove(id: string): boolean {
    const entry = this.byId.get(id);
    if (!entry) return false;
    let node = this.root;
    const path: [Node, string, Node][] = [];
    node.count--;
    for (const character of entry.normalizedText) {
      const child = node.children.get(character)!;
      path.push([node, character, child]);
      child.count--;
      node = child;
    }
    node.entries.delete(id);
    for (const [parent, character, child] of path.reverse()) if (!child.count) parent.children.delete(character);
    this.byId.delete(id);
    return true;
  }
  rebuild(entries: readonly SearchEntry[]): void {
    this.root = new Node(); this.byId.clear();
    for (const entry of entries) this.insert(entry);
  }
  count(prefix: unknown): number {
    if (typeof prefix !== "string") return 0;
    let node = this.root;
    for (const character of normalize(prefix)) {
      const next = node.children.get(character);
      if (!next) return 0;
      node = next;
    }
    return node.count;
  }
  search(prefix: unknown) {
    const started = performance.now();
    let nodesVisited = 0;
    let entriesExamined = 0;
    const entries: SearchEntry[] = [];
    const result = () => ({ entries, nodesVisited, entriesExamined, durationMs: performance.now() - started });
    if (typeof prefix !== "string") return result();
    let node = this.root;
    nodesVisited++;
    for (const character of normalize(prefix)) {
      const next = node.children.get(character);
      if (!next) return result();
      node = next;
      nodesVisited++;
    }
    const stack = [node];
    while (stack.length) {
      const current = stack.pop()!;
      for (const entry of current.entries.values()) {
        entriesExamined++;
        entries.push({ ...entry, tags: [...entry.tags] });
      }
      for (const child of current.children.values()) { stack.push(child); nodesVisited++; }
    }
    rankEntries(entries);
    return result();
  }
}
