import Link from "next/link";
export function PrivateGate({ configured = true }: { configured?: boolean }) {
  return <div className="empty-state"><div className="empty-icon">◎</div><h2>{configured ? "A space that belongs to you." : "Connect your private workspace."}</h2><p>{configured ? "Sign in to manage private data. Public search and the Benchmark Lab are available without an account." : "Configure the Supabase URL and publishable key to enable accounts and private storage. Public search is ready to explore."}</p><Link className="button primary" href="/auth/signin">Sign in</Link></div>;
}
