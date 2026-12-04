import { z } from "zod";
import { api, preflight } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { memoryPatchSchema, memoryResponseSchema } from "@/lib/contracts";
import { requireUser } from "@/lib/db/server";
const idFrom = (request: Request) => z.string().uuid().parse(new URL(request.url).pathname.split("/").pop());
export const PATCH = api(async request => {
  const { db, user } = await requireUser(request);
  const id = idFrom(request);
  const input = memoryPatchSchema.parse(await readJson(request));
  const { data, error } = await db.from("personal_memories").update(input).eq("id", id).eq("user_id", user.id).select().maybeSingle();
  if (error) throw new AppError("DATABASE_ERROR", "The memory could not be updated.", 503);
  if (!data) throw new AppError("NOT_FOUND", "Memory not found.", 404);
  return Response.json(memoryResponseSchema.parse({ version: "1", memory: data }));
});
export const DELETE = api(async request => {
  const { db, user } = await requireUser(request);
  const { error } = await db.from("personal_memories").delete().eq("id", idFrom(request)).eq("user_id", user.id);
  if (error) throw new AppError("DATABASE_ERROR", "The memory could not be deleted.", 503);
  return new Response(null, { status: 204 });
});
export const OPTIONS = preflight;
