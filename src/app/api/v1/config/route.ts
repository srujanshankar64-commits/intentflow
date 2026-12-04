import { api, preflight } from "@/lib/api/handler";
import { hasDatabaseConfig } from "@/lib/db/config";

export const GET = api(async () => {
  const supabaseConfigured = hasDatabaseConfig();
  return Response.json({
    version: "1",
    supabaseConfigured,
    supabaseUrl: supabaseConfigured ? process.env.NEXT_PUBLIC_SUPABASE_URL ?? null : null,
    supabasePublishableKey: supabaseConfigured
      ? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? null
      : null,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL),
    catalogueSource: process.env.CATALOGUE_SOURCE ?? "demo",
  });
});

export const OPTIONS = preflight;
