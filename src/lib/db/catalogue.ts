import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { categorySchema } from "../contracts";
import { demoCatalogue } from "../search/catalogue";
import { Trie } from "../search/trie";
import { AppError } from "../api/errors";
import { hasDatabaseConfig } from "./config";
const rowSchema = z.object({ id: z.string().uuid(), display_text: z.string().min(1).max(256), normalized_text: z.string(), popularity: z.number().nonnegative(), category: categorySchema, tags: z.array(z.string()), price_inr: z.number().nullable() });
type Index = { trie: Trie; entries: typeof demoCatalogue; builtAt: string; source: "demo" | "supabase" };
let cached: Index | undefined;
let expires = 0;
let pending: Promise<Index> | undefined;
async function build(): Promise<Index> {
  const source = process.env.CATALOGUE_SOURCE ?? "demo";
  if (source !== "demo" && source !== "supabase") throw new AppError("INVALID_CONFIG", "Catalogue source is not configured correctly.", 503);
  let entries = demoCatalogue;
  if (source === "supabase") {
    if (!hasDatabaseConfig()) throw new AppError("DATABASE_NOT_CONFIGURED", "The catalogue database is not configured.", 503);
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    entries = [];
    // Read every page; never silently truncate at Supabase's default 1,000-row limit.
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from("search_entries").select("id,display_text,normalized_text,popularity,category,tags,price_inr").order("id").range(offset, offset + 999).abortSignal(AbortSignal.timeout(10000));
      if (error) throw new AppError("CATALOGUE_UNAVAILABLE", "The catalogue is temporarily unavailable.", 503);
      const rows = z.array(rowSchema).parse(data);
      entries.push(...rows.map(r => ({ id: r.id, text: r.display_text, normalizedText: r.normalized_text, popularity: r.popularity, category: r.category, tags: r.tags, priceInr: r.price_inr })));
      if (rows.length < 1000) break;
    }
  }
  return { trie: new Trie(entries), entries, source, builtAt: new Date().toISOString() };
}
export async function catalogue() {
  if (cached && Date.now() < expires) return cached;
  pending ??= build().then(index => { cached = index; expires = Date.now() + 30000; return index; }).finally(() => { pending = undefined; });
  return pending;
}
