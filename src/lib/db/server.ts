import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { hasDatabaseConfig } from "./config";
import { AppError } from "../api/errors";

export async function database(request?: Request) {
  if (!hasDatabaseConfig()) throw new AppError("DATABASE_NOT_CONFIGURED", "Account features need Supabase configuration. Public search is still available.", 503);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const authorization = request?.headers.get("authorization");
  if (authorization) {
    if (!/^Bearer \S+$/.test(authorization)) throw new AppError("UNAUTHORIZED", "A valid bearer token is required.", 401);
    return createClient(url, key, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  }
  const jar = await cookies();
  return createServerClient(url, key, { cookies: {
    getAll: () => jar.getAll(),
    setAll: values => { try { values.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* Server Components are read-only; proxy refreshes cookies. */ } },
  } });
}
export async function requireUser(request?: Request) {
  const db = await database(request);
  const token = request?.headers.get("authorization")?.slice(7);
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) throw new AppError("UNAUTHORIZED", "Sign in to access your private workspace.", 401);
  return { db, user };
}
export async function currentUser() {
  if (!hasDatabaseConfig()) return null;
  try { return (await requireUser()).user; } catch { return null; }
}
