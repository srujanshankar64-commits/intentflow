import type { z } from "zod";
import type { intentSchema } from "../contracts";
import type { SearchEntry } from "./types";
import { normalize } from "./normalize";
import { rankEntries } from "./trie";
const TERM_EQUIVALENTS: Record<string, readonly string[]> = {
  footwear: ["shoes"],
  sneaker: ["shoes"],
  sneakers: ["shoes"],
  headset: ["headphones"],
  headsets: ["headphones"],
  earphone: ["headphones"],
  earphones: ["headphones"],
  earbuds: ["headphones"],
  travelling: ["travel"],
  traveling: ["travel"],
  luggage: ["travel", "bag", "backpack"],
  smartphone: ["phone"],
  smartphones: ["phone"],
  mobile: ["phone"],
  laptop: ["computer"],
};

function tokenVariants(token: string): string[] {
  const variants = [token, ...(TERM_EQUIVALENTS[token] ?? [])];
  if (token.endsWith("s") && token.length > 3) variants.push(token.slice(0, -1));
  return variants;
}

function termMatches(haystack: string, term: string): boolean {
  if (!term) return false;
  if (haystack.includes(term)) return true;
  if ((TERM_EQUIVALENTS[term] ?? []).some(eq => haystack.includes(eq))) return true;
  if (term.endsWith("s") && term.length > 3 && haystack.includes(term.slice(0, -1))) return true;
  const words = term.split(" ").filter(Boolean);
  return words.length > 1 && words.every(word => tokenVariants(word).some(v => haystack.includes(v)));
}

export function retrieveIntent(entries: SearchEntry[], intent: z.infer<typeof intentSchema>) {
  const terms = intent.terms.map(normalize);
  return rankEntries(entries.filter(entry => {
    if (entry.category !== intent.category) return false;
    if (intent.maxPriceInr != null && (entry.priceInr == null || entry.priceInr > intent.maxPriceInr)) return false;
    const haystack = normalize(`${entry.text} ${entry.tags.join(" ")}`);
    return terms.every(term => termMatches(haystack, term));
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
