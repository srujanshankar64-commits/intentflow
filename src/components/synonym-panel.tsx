"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { requestJson } from "@/lib/api/client";
export interface Suggestion { id: string; original_term: string; proposed_synonym: string; source: string; status: string; category: string | null; }
export function SynonymPanel({ suggestions, configured }: { suggestions: Suggestion[]; configured: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(url: string, method: string, body: unknown) {
    setBusy(true); setMessage("");
    try { await requestJson(url, { method, body: JSON.stringify(body) }); setMessage("Saved. Approved mappings apply to your Discovery searches."); router.refresh(); return true; }
    catch (e) { setMessage(e instanceof Error ? e.message : "Request failed."); return false; }
    finally { setBusy(false); }
  }
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const synonym = String(data.get("synonym") ?? "").trim();
    const ok = await send("/api/v1/synonyms", "POST", {
      term: data.get("term"),
      category: data.get("category"),
      ...(synonym ? { synonym } : {}),
    });
    if (ok) form.reset();
  }
  return <div className="stack"><form className="panel form-row" onSubmit={create}><label>Original term<input name="term" required maxLength={80} placeholder="e.g. headphones" /></label><label>Category<select name="category"><option>shopping</option><option>food</option><option>music</option></select></label><label>Candidate (blank uses Gemini)<input name="synonym" maxLength={80} /></label><button className="button primary" disabled={busy}>{busy ? "Working…" : "Create candidate"}</button></form><p className="muted">{configured ? "Submitting sends the term to Gemini. Candidates stay pending until you review them." : "Manual candidates work without Gemini. Fill the candidate field."}</p><p role="status">{message}</p><section className="panel"><h2>Review queue</h2><p className="muted">Most recent 100 suggestions. Approved mappings apply only to your category-matched Discovery searches. Editing returns a mapping to pending.</p>{suggestions.length ? suggestions.map(s => <div className="memory-row" key={s.id}><div><strong>{s.original_term} / {s.proposed_synonym}</strong><p className="muted">{s.category ?? "Category needed"} · {s.source} · <span className={`badge ${s.status === "approved" ? "success" : ""}`}>{s.status}</span></p></div><div className="button-group"><button className="text-button" disabled={busy} onClick={() => { const value = window.prompt("Edit candidate", s.proposed_synonym); if (value && value.trim()) void send(`/api/v1/synonyms/${s.id}`, "PATCH", { proposed_synonym: value.trim(), category: s.category ?? "shopping" }); }}>Edit</button><button className="text-button" disabled={busy || s.status === "pending"} onClick={() => send(`/api/v1/synonyms/${s.id}`, "PATCH", { status: "pending" })}>Revoke</button><button className="button subtle" disabled={busy || s.status === "approved"} onClick={() => send(`/api/v1/synonyms/${s.id}`, "PATCH", { status: "approved" })}>Approve</button><button className="text-button" disabled={busy || s.status === "rejected"} onClick={() => send(`/api/v1/synonyms/${s.id}`, "PATCH", { status: "rejected" })}>Reject</button></div></div>) : <p className="empty-inline">No suggestions yet. Your catalogue is unchanged.</p>}</section></div>;
}
