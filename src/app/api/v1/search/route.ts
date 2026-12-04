import { api, preflight } from "@/lib/api/handler";
import { searchQuerySchema } from "@/lib/contracts";
import { catalogue } from "@/lib/db/catalogue";
import { searchIndex } from "@/lib/search/service";
export const GET = api(async request => {
  const { prefix, offset, limit } = searchQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const index = await catalogue();
  return Response.json(searchIndex(index.trie, prefix, offset, limit, index.source, index.builtAt));
});
export const OPTIONS = preflight;
