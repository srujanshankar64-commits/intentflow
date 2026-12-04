import { z } from "zod";
export const categorySchema = z.enum(["shopping", "food", "music"]);
export const searchQuerySchema = z.object({
  prefix: z.string().max(256).default(""),
  offset: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(10),
}).strict();
export const benchmarkSchema = z.object({ prefix: z.string().max(256), size: z.union([z.literal(100), z.literal(1000), z.literal(10000), z.literal(50000)]) }).strict();
export const intentInputSchema = z.object({ query: z.string().trim().min(3).max(1000) }).strict();
export const intentSchema = z.object({ category: categorySchema, terms: z.array(z.string().trim().min(1).max(80)).min(1).max(8), maxPriceInr: z.number().nonnegative().max(10000000).nullable().optional() }).strict();
export const synonymInputSchema = z.object({ term: z.string().trim().min(1).max(80), category: categorySchema, synonym: z.string().trim().min(1).max(80).optional() }).strict();
export const synonymOutputSchema = z.object({ synonyms: z.array(z.string().trim().min(1).max(80)).max(5) }).strict();
export const platformGroups = {
  shopping: ["amazon", "flipkart"], food: ["swiggy", "zomato"], music: ["youtube-music", "spotify"],
} as const;
export const memoryInputSchema = z.object({
  category: categorySchema, sourcePlatform: z.string(), destinationPlatform: z.string(),
  term: z.string().trim().min(1).max(256), enabled: z.boolean().default(true),
  retentionDays: z.number().int().min(1).max(90).default(30),
  clientId: z.string().uuid().optional(),
}).strict().superRefine((value, ctx) => {
  const platforms: readonly string[] = platformGroups[value.category];
  if (!platforms.includes(value.sourcePlatform) || !platforms.includes(value.destinationPlatform) || value.sourcePlatform === value.destinationPlatform) {
    ctx.addIssue({ code: "custom", message: "Choose distinct platforms in the same category" });
  }
});
export const memoryPatchSchema = z.object({ enabled: z.boolean().optional(), term:z.string().trim().min(1).max(256).optional(), lastUsed:z.literal(true).optional(), expectedUpdatedAt:z.string().datetime({offset:true}).optional() }).strict().refine(v=>v.enabled!==undefined||v.term!==undefined||v.lastUsed!==undefined);
export const memoryQuerySchema = z.object({ offset:z.coerce.number().int().min(0).max(100000).default(0), limit:z.coerce.number().int().min(1).max(100).default(20), category:categorySchema.optional(), destinationPlatform:z.string().optional(), prefix:z.string().trim().max(256).optional(), enabled:z.enum(['true','false']).optional() }).strict().superRefine((v,ctx)=>{
  if(v.destinationPlatform && (!v.category || !(platformGroups[v.category] as readonly string[]).includes(v.destinationPlatform)))ctx.addIssue({code:'custom',message:'Destination must belong to the specified category'});
});
/** Stable v1 storage response: snake_case fields are intentional API names. */
export const memorySchema = z.object({
  id: z.string().uuid(), user_id: z.string().uuid(), category: categorySchema,
  source_platform: z.string(), destination_platform: z.string(), term: z.string(), enabled: z.boolean(),
  created_at: z.string().datetime({ offset: true }), updated_at: z.string().datetime({ offset: true }),
  last_used_at: z.string().datetime({ offset: true }).nullable(), expires_at: z.string().datetime({ offset: true }),
});
export const memoryResponseSchema = z.object({ version: z.literal("1"), memory: memorySchema });
export const memoriesResponseSchema = z.object({
  version: z.literal("1"), memories: z.array(memorySchema), total: z.number().int().nonnegative(),
  offset: z.number().int().nonnegative(), limit: z.number().int().positive(), nextOffset: z.number().int().nonnegative().nullable(),
});
export type MemoryRecord = z.infer<typeof memorySchema>;
export type MemoryResponse = z.infer<typeof memoryResponseSchema>;
export type MemoriesResponse = z.infer<typeof memoriesResponseSchema>;
export const pageQuerySchema = z.object({ offset: z.coerce.number().int().min(0).max(100000).default(0), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict();
export interface ApiErrorBody { version: "1"; error: { code: string; message: string }; }
