"use server";
import { z } from "zod";
import { database } from "@/lib/db/server";
import { redirect } from "next/navigation";
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(8).max(128) });
export async function authenticate(_previous: string, form: FormData): Promise<string> {
  const result = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!result.success) return "Use a valid email and a password of 8–128 characters.";
  let signedUp = false;
  try {
    const db = await database();
    signedUp = form.get("mode") === "signup";
    const response = signedUp ? await db.auth.signUp(result.data) : await db.auth.signInWithPassword(result.data);
    if (response.error) return signedUp ? "Sign-up could not be completed. Please try again later." : "Sign-in failed. Check your credentials and email confirmation.";
    if (signedUp && !response.data.session) return "Check your email to confirm your account, then sign in here.";
  } catch { return "Account access is unavailable. Check the Supabase configuration."; }
  redirect("/workspace");
}
export async function signOut() {
  const db = await database();
  const { error } = await db.auth.signOut();
  if (error) redirect("/auth/signin?error=signout");
  redirect("/");
}
