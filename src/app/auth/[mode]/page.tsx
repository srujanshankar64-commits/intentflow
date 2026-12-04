import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { hasDatabaseConfig } from "@/lib/db/config";
export default async function AuthPage({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode !== "signin" && mode !== "signup") notFound();
  return <main className="auth-page"><Link className="brand" href="/">▰ IntentFlow</Link><section className="auth-panel">
    <p className="eyebrow">YOUR SEARCH, CONNECTED</p><h1>{mode === "signin" ? "Welcome back." : "Make room for intent."}</h1>
    <p className="muted">Save private memories and explore AI-assisted search.</p>
    {hasDatabaseConfig() ? <AuthForm mode={mode} /> : <p className="notice">Account features need Supabase configuration. <Link href="/workspace">Explore public search</Link> while setup is completed.</p>}
    <Link href="/workspace">Continue to the public workspace</Link>
  </section></main>;
}
