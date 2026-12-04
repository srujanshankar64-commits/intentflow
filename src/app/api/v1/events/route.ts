import { api } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { z } from "zod";
import { requireUser } from "@/lib/db/server";
import { catalogue } from "@/lib/db/catalogue";
export const POST = api(async request => {
  const { db, user } = await requireUser(request);
  const { prefix, entryId } = z.object({ prefix: z.string().max(256), consent: z.literal(true), entryId: z.string().uuid().optional() }).strict().parse(await readJson(request));
  const index = await catalogue();
  const run = index.trie.search(prefix);
  if (entryId && !index.entries.some(e=>e.id===entryId)) throw new AppError("INVALID_ENTRY", "Select an existing catalogue record.");
  const { error } = await db.from("search_events").insert({ user_id: user.id, query: null, event_type: entryId ? 'selection' : 'search', entry_id: entryId ?? null, method: "trie", result_count: run.entries.length, nodes_visited: run.nodesVisited, entries_examined: run.entriesExamined, duration_ms: run.durationMs });
  if (error) throw new AppError("DATABASE_ERROR", "The measurement could not be saved.", 503);
  return Response.json({ version: "1", saved: true }, { status: 201 });
});
