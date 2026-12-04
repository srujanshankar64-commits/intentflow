import { api } from "@/lib/api/handler";
import { AppError, readJson } from "@/lib/api/errors";
import { z } from "zod";
import { requireUser } from "@/lib/db/server";
import { categorySchema } from "@/lib/contracts";
export const PATCH = api(async request => {
  const { db, user } = await requireUser(request);
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").pop());
  const input = z.object({ status: z.enum(["approved", "rejected", "pending"]).optional(), proposed_synonym:z.string().trim().min(1).max(80).optional(), category:categorySchema.optional() }).strict().refine(v=>Object.keys(v).length>0).parse(await readJson(request));
  if(input.proposed_synonym || input.category) input.status='pending';
  const { data, error } = await db.from("synonym_suggestions").update(input).eq("id", id).eq("user_id", user.id).select().maybeSingle();
  if (error) throw new AppError("MAPPING_CONFLICT", "The mapping is invalid or duplicates an existing mapping.", 409);
  if (!data) throw new AppError("NOT_FOUND", "Suggestion not found.", 404);
  return Response.json({ version: "1", suggestion: data });
});
