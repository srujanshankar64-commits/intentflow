import { normalize } from "./normalize";
import { rankEntries, Trie } from "./trie";
import type { Category, SearchEntry } from "./types";
export interface Mapping { original_term: string; proposed_synonym: string; category: Category; status: string; }
export interface Signal { entry_id: string; selections: number; last_selected: string; }
export function adaptiveRank(entries: SearchEntry[], signals: Signal[], now = Date.now()) {
  const boosts = new Map(signals.map(s => [s.entry_id, 30 * Math.log2(1 + Number(s.selections)) + 15 * Math.exp(-Math.max(0, now - Date.parse(s.last_selected)) / 604800000)]));
  const stable = rankEntries([...entries]);
  return stable.sort((a,b) => (b.popularity + (boosts.get(b.id) ?? 0)) - (a.popularity + (boosts.get(a.id) ?? 0)));
}
export function expandedSearch(trie: Trie, entries: SearchEntry[], query: string, mappings: Mapping[], category?: Category) {
  const normalized = normalize(query);
  const found = new Map(trie.search(query).entries.filter(e => !category || e.category === category).map(e => [e.id,e]));
  const words = normalized.split(" ").filter(Boolean);
  for (const entry of entries) {
    if (category && entry.category !== category) continue;
    const tokens = normalize(`${entry.text} ${entry.tags.join(" ")}`).split(" ");
    if (words.length && words.every(word => tokens.some(t => t.startsWith(word)))) found.set(entry.id,entry);
  }
  for (const mapping of mappings) {
    if (mapping.status !== "approved" || (category && mapping.category !== category)) continue;
    const from = normalize(mapping.original_term), to = normalize(mapping.proposed_synonym);
    const replacement = normalized === from ? to : normalized === to ? from : null;
    if (!replacement) continue;
    for (const entry of entries) if (entry.category === mapping.category && normalize(`${entry.text} ${entry.tags.join(" ")}`).split(" ").some(t => t === replacement)) found.set(entry.id,entry);
  }
  return rankEntries([...found.values()]);
}
export function boundedDistance(a: string, b: string, bound = 2) {
  if (Math.abs(a.length-b.length)>bound) return bound+1;
  let previous = Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++) {
    const row = Array(b.length+1).fill(bound+1); row[0]=i;
    for(let j=Math.max(1,i-bound);j<=Math.min(b.length,i+bound);j++) row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+Number(a[i-1]!==b[j-1]));
    if(Math.min(...row)>bound) return bound+1;
    previous=row;
  }
  return previous[b.length];
}
export function typoSuggestions(query: string, entries: SearchEntry[]) {
  const q=normalize(query); if(q.length<3||q.length>40||q.includes(" ")) return [];
  const terms=[...new Set(entries.flatMap(e=>normalize(`${e.text} ${e.tags.join(" ")}`).split(" ")))].filter(t=>t.length>=3&&t.length<=40).sort().slice(0,2000);
  const bound=q.length<6?1:2;
  return terms.map(term=>({term,distance:boundedDistance(q,term,bound)})).filter(x=>x.distance>0&&x.distance<=bound).sort((a,b)=>a.distance-b.distance||a.term.localeCompare(b.term)).slice(0,3).map(x=>x.term);
}
