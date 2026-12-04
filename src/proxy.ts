import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasDatabaseConfig } from "./lib/db/config";
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!hasDatabaseConfig() || request.headers.has("authorization")) return response;
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: values => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await client.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/workspace/:path*", "/api/v1/memories/:path*", "/api/v1/ai/:path*", "/api/v1/synonyms/:path*", "/api/v1/events", "/auth/:path*"] };
