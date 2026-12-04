import type { z } from "zod";
import type { intentSchema } from "../contracts";
import type { SearchEntry } from "./types";
import { normalize } from "./normalize";
import { rankEntries } from "./trie";
const CANONICAL_CONCEPT: Record<string, string> = {
  shoe: "shoes",
  shoes: "shoes",
  footwear: "shoes",
  sneaker: "shoes",
  sneakers: "shoes",
  headphone: "headphones",
  headphones: "headphones",
  headset: "headphones",
  headsets: "headphones",
  earphone: "headphones",
  earphones: "headphones",
  earbuds: "headphones",
  travel: "travel",
  travelling: "travel",
  traveling: "travel",
  luggage: "travel",
  phone: "phone",
  phones: "phone",
  smartphone: "phone",
  smartphones: "phone",
  mobile: "phone",
  computer: "computer",
  computers: "computer",
  laptop: "computer",
  laptops: "computer",
};

const STOPWORDS = new Set(["a", "an", "and", "for", "in", "of", "on", "or", "the", "to", "with"]);

function canonicalToken(token: string): string {
  if (CANONICAL_CONCEPT[token]) return CANONICAL_CONCEPT[token];
  if (token.endsWith("s") && token.length > 3) {
    const singular = token.slice(0, -1);
    return CANONICAL_CONCEPT[singular] ?? singular;
  }
  return token;
}

function termSignature(term: string): Set<string> {
  const sig = new Set<string>();
  for (const word of term.split(" ")) {
    if (!word || STOPWORDS.has(word)) continue;
    sig.add(canonicalToken(word));
  }
  return sig;
}

function groupOverlappingTerms(terms: string[]): string[][] {
  const signatures = terms.map(termSignature);
  const visited = new Array<boolean>(terms.length).fill(false);
  const groups: string[][] = [];

  for (let i = 0; i < terms.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const queue = [i];
    const groupTerms: string[] = [];
    const groupSig = new Set(signatures[i]);

    while (queue.length) {
      const idx = queue.shift()!;
      groupTerms.push(terms[idx]);
      for (let j = 0; j < terms.length; j++) {
        if (visited[j]) continue;
        if ([...signatures[j]].some(tok => groupSig.has(tok))) {
          visited[j] = true;
          for (const tok of signatures[j]) groupSig.add(tok);
          queue.push(j);
        }
      }
    }
    groups.push(groupTerms);
  }
  return groups;
}

function termMatches(haystack: string, term: string): boolean {
  if (!term) return false;
  if (haystack.includes(term)) return true;
  const canonical = canonicalToken(term);
  if (canonical !== term && haystack.includes(canonical)) return true;
  const words = term.split(" ").filter(Boolean);
  return words.length > 1 && words.every(word => haystack.includes(word) || haystack.includes(canonicalToken(word)));
}

export function retrieveIntent(entries: SearchEntry[], intent: z.infer<typeof intentSchema>) {
  const terms = intent.terms.map(normalize).filter(Boolean);
  if (!terms.length) return [];
  const conceptGroups = groupOverlappingTerms(terms);
  return rankEntries(entries.filter(entry => {
    if (entry.category !== intent.category) return false;
    if (intent.maxPriceInr != null && (entry.priceInr == null || entry.priceInr > intent.maxPriceInr)) return false;
    const haystack = normalize(`${entry.text} ${entry.tags.join(" ")}`);
    return conceptGroups.every(group => group.some(term => termMatches(haystack, term)));
  }));
}
/** Limited, transparent fallback; it does not pretend to understand arbitrary language. */
export function parseLocalIntent(query: string): z.infer<typeof intentSchema> | null {
  const q = normalize(query);
  const match = q.match(/(?:under|below|less than|up to)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/);
  const price = match ? Number(match[1].replaceAll(",", "")) : /affordable|budget/.test(q) ? 2000 : null;
  if (price !== null && price > 10000000) return null;

  const shoppingRules: [RegExp, string][] = [
    [/shoes?|sneakers?/, "shoes"],
    [/headphones?|headsets?/, "headphones"],
    [/travel|travelling|traveling|backpack/, "travel"],
    [/phone|smartphone/, "phone"],
    [/camera|photography/, "camera"],
    [/keyboard|laptop/, "computer"],
  ];
  for (const [re, term] of shoppingRules) {
    if (re.test(q)) return { category: "shopping", terms: [term], maxPriceInr: price };
  }

  const foodRules: [RegExp, string][] = [
    [/biryani/, "biryani"],
    [/pizza/, "pizza"],
    [/coffee|cappuccino|latte/, "coffee"],
    [/dosa/, "dosa"],
    [/paneer/, "paneer"],
    [/chicken/, "chicken"],
    [/vegetarian|veg\b/, "vegetarian"],
    [/breakfast/, "breakfast"],
    [/dinner/, "dinner"],
  ];
  for (const [re, term] of foodRules) {
    if (re.test(q)) return { category: "food", terms: [term], maxPriceInr: price };
  }

  const musicRules: [RegExp, string][] = [
    [/piano/, "piano"],
    [/acoustic/, "acoustic"],
    [/carnatic/, "carnatic"],
    [/lo-fi|lofi/, "focus"],
    [/jazz/, "jazz"],
    [/indie/, "indie"],
    [/workout|gym/, "fitness"],
    [/ambient/, "ambient"],
    [/instrumental/, "instrumental"],
    [/relax|calm/, "relax"],
  ];
  for (const [re, term] of musicRules) {
    if (re.test(q)) return { category: "music", terms: [term], maxPriceInr: price };
  }

  return null;
}
