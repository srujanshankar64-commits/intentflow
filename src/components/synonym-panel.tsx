"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { requestJson } from "@/lib/api/client";
export interface Suggestion { id: string; original_term: string; proposed_synonym: string; source: string; status: string; }
export function SynonymPanel({ suggestions, configured }: { suggestions: Suggestion[]; configured: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(url: string, method: string, body: unknown) {
    setBusy(true); setMessage("");
    try { await requestJson(url, { method, body: JSON.stringify(body) }); setMessage("Saved. Reviewed suggestions are not indexed automatically."); router.refresh(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Request failed."); }
    finally { setBusy(false); }
  }
  return <div className="stack"><form className="panel form-row" onSubmit={e => { e.preventDefault(); void send("/api/v1/synonyms", "POST", { term: new FormData(e.currentTarget).get("term") }); }}><label>Original term<input name="term" required maxLength={80} placeholder="e.g. headphones" /></label><button className="button primary" disabled={busy || !configured}>{busy ? "Working…" : "Propose synonyms"}</button></form><p className="muted">{configured ? "Submitting sends the term to Gemini. Candidates stay pending until you review them." : "Configure Gemini on the server to enable suggestions."}</p><p role="status">{message}</p><section className="panel"><h2>Review queue</h2><p className="muted">Most recent 100 suggestions. Approval records your review; search expansion arrives in Prompt 2.</p>{suggestions.length ? suggestions.map(s => <div className="memory-row" key={s.id}><div><strong>{s.original_term} / {s.proposed_synonym}</strong><p className="muted">{s.source} · {s.status}</p></div>{s.status === "pending" && <div className="button-group"><button className="button subtle" disabled={busy} onClick={() => send(`/api/v1/synonyms/${s.id}`, "PATCH", { status: "approved" })}>Approve</button><button className="text-button" disabled={busy} onClick={() => send(`/api/v1/synonyms/${s.id}`, "PATCH", { status: "rejected" })}>Reject</button></div>}</div>) : <p className="empty-inline">No suggestions yet. Your catalogue is unchanged.</p>}</section></div>;
}
