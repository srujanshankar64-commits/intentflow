"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { platformGroups, type MemoryRecord } from "@/lib/contracts";
import type { Category } from "@/lib/search/types";
import { requestJson } from "@/lib/api/client";
export type Memory = MemoryRecord;
export function MemoryPanel({ memories, total, offset }: { memories: Memory[]; total: number; offset: number }) {
  const router = useRouter();
  const [category, setCategory] = useState<Category>("shopping");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function mutate(url: string, method: string, body?: unknown) {
    setBusy(true); setMessage("");
    try { await requestJson(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) }); router.refresh(); setMessage("Memory updated."); return true; }
    catch (e) { setMessage(e instanceof Error ? e.message : "Request failed."); return false; }
    finally { setBusy(false); }
  }
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const data = new FormData(form);
    if (await mutate("/api/v1/memories", "POST", { category, sourcePlatform: platformGroups[category][0], destinationPlatform: platformGroups[category][1], term: data.get("term"), retentionDays: Number(data.get("retention")), enabled: true })) form.reset();
  }
  return <div className="stack"><form onSubmit={create} className="panel stack"><h2>Save a search intentionally.</h2><div className="form-row"><label>Category<select value={category} onChange={e => setCategory(e.target.value as Category)}>{Object.keys(platformGroups).map(c => <option key={c}>{c}</option>)}</select></label><label>Keep for<select name="retention"><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label></div><p className="muted">{platformGroups[category].join(" → ")}</p><label>Search term<input name="term" required maxLength={256} placeholder="Something you want to find again" /></label><button className="button primary" disabled={busy}>Save private memory</button></form><p role="status">{message}</p>
    <section className="panel"><div className="panel-top"><h2>Your memories</h2><span className="badge">{total} unexpired</span></div>{memories.length ? memories.map(memory => <article className="memory-row" key={memory.id}><div><strong>{memory.term}</strong><p className="muted">{memory.category} · {memory.source_platform} → {memory.destination_platform}</p><small>Expires {new Date(memory.expires_at).toISOString().slice(0, 10)} · {memory.enabled ? "Enabled" : "Paused"}</small></div><div className="button-group"><button className="button subtle" disabled={busy} onClick={() => mutate(`/api/v1/memories/${memory.id}`, "PATCH", { enabled: !memory.enabled })}>{memory.enabled ? "Pause" : "Enable"}</button><button className="text-button danger" disabled={busy} onClick={() => { if (window.confirm(`Delete “${memory.term}”?`)) void mutate(`/api/v1/memories/${memory.id}`, "DELETE"); }}>Delete</button></div></article>) : <p className="empty-inline">No saved memories. Nothing is collected automatically.</p>}<div className="pagination"><button className="button subtle" disabled={offset === 0} onClick={() => router.push(`/workspace/memory?offset=${Math.max(0, offset - 20)}`)}>Previous</button><span>{Math.min(total, offset + 20)} of {total}</span><button className="button subtle" disabled={offset + 20 >= total} onClick={() => router.push(`/workspace/memory?offset=${offset + 20}`)}>Next</button></div></section></div>;
}
