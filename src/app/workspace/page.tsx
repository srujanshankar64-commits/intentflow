import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { SearchPanel } from "@/components/search-panel";
import { currentUser } from "@/lib/db/server";
export default async function SearchPage() {
  const user = await currentUser();
  return <><PageHeading eyebrow="FIND YOUR NEXT THING" title="Search Workspace">A few letters are all it takes. Explore every matching entry, ranked with a clear and consistent order.</PageHeading><div className="workspace-search-grid"><SearchPanel signedIn={Boolean(user)} /><aside className="search-aside"><section><p className="eyebrow">UNDER THE SURFACE</p><h2>One prefix.<br />A direct path.</h2><p>The Trie follows the characters you type, explores the matching branch and ranks all matching entries before returning a page.</p><div className="mini-path"><span>c</span><span>a</span><span>m</span><span>…</span></div></section><section><h3>Know what you’re seeing</h3><p>Popularity scores in the demo are illustrative weights. They are not real usage analytics.</p><p>Elapsed time includes traversal and ranking. Database loading and index building are outside that measurement.</p><Link className="text-link" href="/workspace/benchmark">Explore the Benchmark Lab</Link></section></aside></div></>;
}
