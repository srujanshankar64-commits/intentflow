import type { z } from "zod";
import type { intentSchema } from "../contracts";
import type { SearchEntry } from "./types";
import { normalize } from "./normalize";
import { rankEntries } from "./trie";
export function retrieveIntent(entries: SearchEntry[], intent: z.infer<typeof intentSchema>) {
  const terms = intent.terms.map(normalize);
  return rankEntries(entries.filter(entry => entry.category === intent.category && terms.every(term => normalize(`${entry.text} ${entry.tags.join(" ")}`).includes(term))));
}
