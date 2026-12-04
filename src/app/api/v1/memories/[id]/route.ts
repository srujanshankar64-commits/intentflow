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
  const {expectedUpdatedAt,lastUsed,...changes}=input;
  let update=db.from("personal_memories").update({...changes,...(lastUsed?{last_used_at:new Date().toISOString()}:{})}).eq("id", id).eq("user_id", user.id).gt('expires_at',new Date().toISOString());
  if(expectedUpdatedAt) update=update.eq('updated_at',expectedUpdatedAt);
  const { data, error } = await update.select().maybeSingle();
  if (error) throw new AppError("DATABASE_ERROR", "The memory could not be updated.", 503);
  if (!data) throw new AppError(expectedUpdatedAt?"SYNC_CONFLICT":"NOT_FOUND", expectedUpdatedAt?"Memory changed, expired or is unavailable. Refresh before retrying.":"Memory not found.", expectedUpdatedAt?409:404);
  return Response.json(memoryResponseSchema.parse({ version: "1", memory: data }));
});
export const DELETE = api(async request => {
  const { db, user } = await requireUser(request);
  const { error } = await db.from("personal_memories").delete().eq("id", idFrom(request)).eq("user_id", user.id);
  if (error) throw new AppError("DATABASE_ERROR", "The memory could not be deleted.", 503);
  return new Response(null, { status: 204 });
});
export const OPTIONS = preflight;
