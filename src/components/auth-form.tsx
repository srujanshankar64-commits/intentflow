"use client";
import { useActionState } from "react";
import Link from "next/link";
import { authenticate } from "@/app/auth/actions";
export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const [message, action, pending] = useActionState(authenticate, "");
  return <form action={action} className="stack auth-form">
    <input type="hidden" name="mode" value={mode} />
    <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
    <label>Password<input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} maxLength={128} /></label>
    {message && <p role="status" className="notice">{message}</p>}
    <button className="button primary" disabled={pending}>{pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
    <p className="muted">{mode === "signup" ? "Already have an account?" : "New to IntentFlow?"} <Link href={mode === "signup" ? "/auth/signin" : "/auth/signup"}>{mode === "signup" ? "Sign in" : "Create an account"}</Link></p>
  </form>;
}
