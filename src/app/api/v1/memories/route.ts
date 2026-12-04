import { api, preflight } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { memoryInputSchema, pageQuerySchema, memoriesResponseSchema, memoryResponseSchema } from "@/lib/contracts";
import { requireUser } from "@/lib/db/server";
export const GET = api(async request => {
  const { db, user } = await requireUser(request);
  const { offset, limit } = pageQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const { data, count, error } = await db.from("personal_memories").select("*", { count: "exact" }).eq("user_id", user.id).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (error) throw new AppError("DATABASE_ERROR", "Memories could not be loaded.", 503);
  return Response.json(memoriesResponseSchema.parse({ version: "1", memories: data, total: count ?? 0, offset, limit, nextOffset: offset + limit < (count ?? 0) ? offset + limit : null }));
});
export const POST = api(async request => {
  const { db, user } = await requireUser(request);
  const input = memoryInputSchema.parse(await readJson(request));
  const { data, error } = await db.from("personal_memories").insert({ user_id: user.id, category: input.category, source_platform: input.sourcePlatform, destination_platform: input.destinationPlatform, term: input.term, enabled: input.enabled, expires_at: new Date(Date.now() + input.retentionDays * 86400000).toISOString() }).select().single();
  if (error) throw new AppError("DATABASE_ERROR", "The memory could not be saved.", 503);
  return Response.json(memoryResponseSchema.parse({ version: "1", memory: data }), { status: 201 });
});
export const OPTIONS = preflight;
