import { api } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { synonymInputSchema } from "@/lib/contracts";
import { requireUser } from "@/lib/db/server";
import { enforceAiLimit, proposeSynonyms } from "@/lib/ai/gemini";
export const POST = api(async request => {
  const { user, db } = await requireUser(request);
  const { term } = synonymInputSchema.parse(await readJson(request));
  enforceAiLimit(user.id);
  const { synonyms } = await proposeSynonyms(term);
  const unique = [...new Set(synonyms)].filter(s => s.toLowerCase() !== term.toLowerCase());
  if (!unique.length) return Response.json({ version: "1", suggestions: [] });
  const { data, error } = await db.from("synonym_suggestions").insert(unique.map(synonym => ({ user_id: user.id, original_term: term, proposed_synonym: synonym, source: "gemini", status: "pending" }))).select();
  if (error) throw new AppError("DATABASE_ERROR", "Suggestions could not be saved.", 503);
  return Response.json({ version: "1", suggestions: data }, { status: 201 });
});
