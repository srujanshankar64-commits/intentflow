import { api } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { synonymInputSchema } from "@/lib/contracts";
import { requireUser } from "@/lib/db/server";
import { enforceAiLimit, proposeSynonyms } from "@/lib/ai/gemini";
export const POST = api(async request => {
  const { user, db } = await requireUser(request);
  const { term, category, synonym } = synonymInputSchema.parse(await readJson(request));
  if(!synonym) enforceAiLimit(user.id);
  const { synonyms } = synonym ? {synonyms:[synonym]} : await proposeSynonyms(term);
  const unique = [...new Set(synonyms)].filter(s => s.toLowerCase() !== term.toLowerCase());
  if (!unique.length) return Response.json({ version: "1", suggestions: [] });
  const { data, error } = await db.from("synonym_suggestions").insert(unique.map(candidate => ({ user_id: user.id, original_term: term.trim().toLowerCase(), proposed_synonym: candidate.trim().toLowerCase(), category, source: synonym ? "manual" : "gemini", status: "pending" }))).select();
  if (error) throw new AppError(error.code==='23505'?'DUPLICATE_MAPPING':'DATABASE_ERROR', error.code==='23505'?'This mapping already exists. Edit or review it in the queue.':'Suggestions could not be saved.', error.code==='23505'?409:503);
  return Response.json({ version: "1", suggestions: data }, { status: 201 });
});
