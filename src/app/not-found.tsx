import Link from "next/link";
export default function NotFound() { return <main className="auth-page"><h1>That path ends here.</h1><p>The page you’re looking for doesn’t exist.</p><Link className="button primary" href="/workspace">Open the workspace</Link></main>; }
