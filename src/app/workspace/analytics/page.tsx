import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { PrivateGate } from "@/components/private-gate";
import { currentUser, database } from "@/lib/db/server";
import { hasDatabaseConfig } from "@/lib/db/config";
export default async function AnalyticsPage() {
  const user = await currentUser();
  let body;
  if (!user) body = <PrivateGate configured={hasDatabaseConfig()} />;
  else {
    const db = await database();
    const { data, error } = await db.from("search_events").select("id,event_type,method,result_count,nodes_visited,entries_examined,duration_ms,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
    const summary = await db.rpc("intentflow_analytics");
    body = error || summary.error ? <p className="notice">Analytics could not be loaded. Please check the database connection.</p> : <section className="panel"><h2>Your saved measurements</h2><p>Last 30 days: {(summary.data as {event_type:string;events:number}[] ?? []).map(row=>`${row.events} ${row.event_type} events`).join(" · ") || "No activity yet"}</p><p className="muted">Latest 100 opt-in measurements. Query text is never stored.</p>{data.length ? <div className="table-scroll"><table><thead><tr><th>Event</th><th>UTC time</th><th>Matches</th><th>Nodes</th><th>Entries</th><th>Duration</th></tr></thead><tbody>{data.map(event => <tr key={event.id}><td>{event.event_type}</td><td>{new Date(event.created_at).toISOString().replace("T", " ").slice(0, 19)}</td><td>{event.result_count}</td><td>{event.nodes_visited}</td><td>{event.entries_examined}</td><td>{Number(event.duration_ms).toFixed(3)} ms</td></tr>)}</tbody></table></div> : <div className="empty-inline"><p>No measurements saved yet. Run a search and choose “Save a measurement” to add one.</p><Link className="button subtle" href="/workspace">Open Search Workspace</Link></div>}</section>;
  }
  return <><PageHeading eyebrow="EVIDENCE OVER ASSUMPTIONS" title="Search Analytics">Your saved execution measurements, with no invented traffic and no automatic query history.</PageHeading>{body}</>;
}
