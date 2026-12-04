import { api } from "@/lib/api/handler";
import { readJson } from "@/lib/api/errors";
import { intentInputSchema } from "@/lib/contracts";
import { requireUser } from "@/lib/db/server";
import { catalogue } from "@/lib/db/catalogue";
import { enforceAiLimit, interpretIntent } from "@/lib/ai/gemini";
import { retrieveIntent } from "@/lib/search/intent";
export const POST = api(async request => {
  const { user } = await requireUser(request);
  const { query } = intentInputSchema.parse(await readJson(request));
  enforceAiLimit(user.id);
  const intent = await interpretIntent(query);
  const index = await catalogue();
  const results = retrieveIntent(index.entries, intent);
  return Response.json({ version: "1", intent, results, totalMatches: results.length, source: index.source });
});
