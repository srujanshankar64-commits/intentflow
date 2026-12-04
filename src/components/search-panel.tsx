"use client";
import { useEffect, useState } from "react";
import type { SearchResponse } from "@/lib/search/types";
import { requestJson } from "@/lib/api/client";
import { Icon } from "./icon";
export function SearchPanel({ compact = false, signedIn = false }: { compact?: boolean; signedIn?: boolean }) {
  const [prefix, setPrefix] = useState("cam");
  const [offset, setOffset] = useState(0);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const limit = compact ? 4 : 6;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError(""); setSaved("");
      try { setResponse(await requestJson<SearchResponse>(`/api/v1/search?${new URLSearchParams({ prefix, offset: String(offset), limit: String(limit) })}`, { signal: controller.signal })); }
      catch (e) { if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : "Search failed."); setResponse(null); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [prefix, offset, limit]);
  function change(value: string) { setPrefix(value); setOffset(0); setLoading(true); }
  async function saveMeasurement() {
    setSaving(true); setSaved("");
    try { await requestJson("/api/v1/events", { method: "POST", body: JSON.stringify({ prefix, consent: true }) }); setSaved("A fresh measurement was saved. Your query text was not stored."); }
    catch (e) { setSaved(e instanceof Error ? e.message : "Could not save."); }
    finally { setSaving(false); }
  }
  return <section className={`search-panel ${compact ? "compact" : ""}`} aria-label="Live autocomplete">
    <div className="panel-top"><span className="eyebrow">{compact ? "TRY A LITTLE INTENT" : "CATALOGUE SEARCH"}</span><span className="badge">Live API</span></div>
    <label className="search-input"><Icon name="search" size={23} /><span className="sr-only">Search prefix</span><input value={prefix} onChange={e => change(e.target.value)} maxLength={256} placeholder="Start with a few letters…" autoComplete="off" spellCheck={false} /><kbd>Prefix</kbd></label>
    <div className="search-status" role="status">{loading ? "Searching…" : error || `${response?.totalMatches ?? 0} matches · ranked by popularity`}</div>
    <div aria-busy={loading} className={loading ? "results pending" : "results"}>
      {response?.results.map(entry => <button className="result-row" key={entry.id} onClick={() => change(entry.text)}><span className="result-icon"><Icon name={entry.category === "shopping" ? "search" : entry.category === "music" ? "intent" : "memory"} size={18} /></span><span className="result-name">{entry.text}<small>{entry.category}</small></span><span className="score">{entry.popularity}<small>score</small></span></button>)}
      {!loading && !error && response?.totalMatches === 0 && <p className="empty-inline">No matches. Try “cam”, “phone”, “coffee” or an empty prefix for the whole catalogue.</p>}
    </div>
    {response && <>
      <div className="search-footer"><span>{response.metadata.source === "demo" ? "Demo catalogue · illustrative scores" : "Supabase catalogue"}</span><span>{response.metadata.durationMs.toFixed(3)} ms</span></div>
      {!compact && <><dl className="metrics"><div><dt>Total matches</dt><dd>{response.totalMatches}</dd></div><div><dt>Returned</dt><dd>{response.returned}</dd></div><div><dt>Trie nodes visited</dt><dd>{response.metadata.nodesVisited}</dd></div><div><dt>Entries examined</dt><dd>{response.metadata.entriesExamined}</dd></div></dl><div className="pagination"><button className="button subtle" disabled={loading || offset === 0} onClick={() => { setLoading(true); setOffset(Math.max(0, offset - limit)); }}>Previous</button><span>{response.totalMatches ? offset + 1 : 0}–{offset + response.returned} of {response.totalMatches}</span><button className="button subtle" disabled={loading || response.nextOffset === null} onClick={() => { setLoading(true); setOffset(response.nextOffset!); }}>Next</button></div>
      {signedIn && <div className="save-measurement"><button className="text-button" disabled={loading || saving} onClick={saveMeasurement}>{saving ? "Saving…" : "Save a measurement to my analytics"}</button><p className="muted">Opt-in only. Saves a new timed run, without the query text.</p><p role="status">{saved}</p></div>}</>}
    </>}
  </section>;
}
