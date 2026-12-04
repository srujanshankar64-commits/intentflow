"use client";
import { useState } from "react";
import { requestJson } from "@/lib/api/client";
import type { SearchEntry } from "@/lib/search/types";
export function AiPanel({ configured }: { configured: boolean }) {
  const [query, setQuery] = useState("I need a phone with a great camera.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ intent: { category: string; terms: string[]; maxPriceInr?: number | null }; results: SearchEntry[]; interpretation:string; warning:string } | null>(null);
  async function search(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try { setResult(await requestJson("/api/v1/ai/intent", { method: "POST", body: JSON.stringify({ query }) })); }
    catch (e) { setError(e instanceof Error ? e.message : "Intent search failed."); }
    finally { setBusy(false); }
  }
  return <div className="stack">{!configured && <p className="notice">Gemini is not configured. Limited local rules support shopping (shoes, headphones, phones, cameras, travel), food (biryani, pizza, coffee, dosa, paneer) and music (piano, acoustic, jazz, ambient, workout) with INR price ceilings. Affordable means at most ₹2,000.</p>}<form onSubmit={search} className="panel stack"><label>What are you looking for?<textarea value={query} onChange={e => setQuery(e.target.value)} minLength={3} maxLength={1000} required rows={3} /></label><p className="muted">When Gemini is configured, submitting sends this request to Google. Otherwise local rules are used. Demo prices are illustrative, not live inventory.</p><button className="button primary" disabled={busy}>{busy ? "Understanding intent…" : "Find catalogue matches"}</button></form>{error && <p role="alert" className="notice">{error}</p>}{result && <section className="panel"><p className="eyebrow">VALIDATED INTERPRETATION</p><h2>{result.intent.category}</h2><p>{result.interpretation} · Maximum price: {result.intent.maxPriceInr == null ? "none" : `₹${result.intent.maxPriceInr}`}</p><p role="status">{result.warning}</p><p>{result.intent.terms.join(" + ")}</p><hr />{result.results.length ? result.results.map(entry => <div key={entry.id} className="static-row"><strong>{entry.text}</strong><span className="muted">{entry.category} · {entry.priceInr == null ? "No demo price" : `₹${entry.priceInr} (demo)`}</span></div>) : <p>No catalogue records match every interpreted term. Try a more specific request.</p>}</section>}</div>;
}
