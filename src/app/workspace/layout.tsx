import Link from "next/link";
import { WorkspaceNav } from "@/components/nav";
import { currentUser } from "@/lib/db/server";
import { signOut } from "@/app/auth/actions";
export const dynamic = "force-dynamic";
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return <div className="workspace"><a className="skip-link" href="#workspace-main">Skip to content</a><aside className="sidebar"><Link className="brand" href="/"><span className="brand-mark">▰</span> IntentFlow</Link><div className="workspace-label"><span className="workspace-avatar">IF</span><div>Personal workspace<small>{user ? "Signed in" : "Public exploration"}</small></div></div><p className="nav-label">EXPLORE</p><WorkspaceNav /><div className="sidebar-bottom"><div className="foundation-label"><span>IntentFlow Platform</span><small>Search · Intelligence · Memory</small></div><Link href="/">Back to website</Link></div></aside><div className="workspace-body"><header className="workspace-topbar"><span>Workspace <span className="topbar-divider">/</span> <span className="muted">IntentFlow</span></span><div className="account-nav">{user ? <><span className="account-email">{user.email}</span><form action={signOut}><button className="text-button">Sign out</button></form></> : <><span className="muted">Exploring as guest</span><Link className="button small subtle" href="/auth/signin">Sign in</Link></>}</div></header><main id="workspace-main" className="workspace-content">{children}</main><footer className="workspace-footer">IntentFlow <span>Deterministic search · Explicit controls</span></footer></div></div>;
}
