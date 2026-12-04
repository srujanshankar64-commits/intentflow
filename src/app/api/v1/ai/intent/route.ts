import { api } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { intentInputSchema } from "@/lib/contracts";
import { requireUser } from "@/lib/db/server";
import { catalogue } from "@/lib/db/catalogue";
import { enforceAiLimit, interpretIntent } from "@/lib/ai/gemini";
import { retrieveIntent, parseLocalIntent } from "@/lib/search/intent";
export const POST = api(async request => {
  const { query } = intentInputSchema.parse(await readJson(request));
  let intent; let interpretation = "local-rules"; let warning = "Limited local interpretation. Affordable means at most ₹2,000 in this demo.";
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL) {
    const { user } = await requireUser(request); enforceAiLimit(user.id);
    try { intent = await interpretIntent(query); interpretation = "gemini"; warning = ""; }
    catch (error) { if (!(error instanceof AppError)) throw error; warning = `${error.message} Using limited local rules.`; }
  }
  intent ??= parseLocalIntent(query);
  if (!intent) throw new AppError("UNSUPPORTED_LOCAL_INTENT", "Local mode supports shoes, headphones, phones, cameras and travel with INR price limits. Configure Gemini for broader interpretation.", 422);
  const index = await catalogue();
  const results = retrieveIntent(index.entries, intent);
  return Response.json({ version: "1", intent, results, totalMatches: results.length, source: index.source, interpretation, warning });
});
