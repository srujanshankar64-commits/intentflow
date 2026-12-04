import { api } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { z } from "zod";
import { requireUser } from "@/lib/db/server";
export const PATCH = api(async request => {
  const { db, user } = await requireUser(request);
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").pop());
  const input = z.object({ status: z.enum(["approved", "rejected"]) }).strict().parse(await readJson(request));
  const { data, error } = await db.from("synonym_suggestions").update(input).eq("id", id).eq("user_id", user.id).select().maybeSingle();
  if (error) throw new AppError("DATABASE_ERROR", "The review could not be saved.", 503);
  if (!data) throw new AppError("NOT_FOUND", "Suggestion not found.", 404);
  return Response.json({ version: "1", suggestion: data });
});
