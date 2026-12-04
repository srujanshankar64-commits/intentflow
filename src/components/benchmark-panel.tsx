"use client";
import { useState } from "react";
import type { BenchmarkResult } from "@/lib/search/benchmark";
import { requestJson } from "@/lib/api/client";
export function BenchmarkPanel() {
  const [prefix, setPrefix] = useState("cam");
  const [size, setSize] = useState(10000);
  const [run, setRun] = useState<BenchmarkResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function benchmark(e: React.FormEvent) {
    e.preventDefault(); setPending(true); setError("");
    try { setRun(await requestJson<BenchmarkResult>("/api/v1/benchmark", { method: "POST", body: JSON.stringify({ size, prefix }) })); }
    catch (e) { setError(e instanceof Error ? e.message : "Benchmark failed."); }
    finally { setPending(false); }
  }
  return <div className="stack"><form className="panel form-row" onSubmit={benchmark}><label>Search prefix<input value={prefix} maxLength={256} onChange={e => setPrefix(e.target.value)} placeholder="Empty matches all entries" /></label><label>Generated dataset<select value={size} onChange={e => setSize(Number(e.target.value))}>{[100, 1000, 10000, 50000].map(n => <option key={n} value={n}>{n.toLocaleString()} entries</option>)}</select></label><button className="button primary" disabled={pending}>{pending ? "Measuring…" : "Run benchmark"}</button></form>
    {error && <p role="alert" className="notice">{error}</p>}
    {run ? <section className="panel" aria-live="polite"><div className="panel-top"><h2>One query. Two paths.</h2><span className="badge success">Results verified equal</span></div><p className="muted">Measured prefix “{run.prefix || "(empty)"}” · {run.datasetSize.toLocaleString()} synthetic entries · {run.totalMatches.toLocaleString()} matches</p>
      <div className="benchmark-bars"><div><span>Full scan <strong>{run.scan.entriesExamined.toLocaleString()} entry examinations</strong></span><div className="bar-track"><div className="bar scan" style={{ width: "100%" }} /></div></div><div><span>Trie <strong>{run.trie.entriesExamined.toLocaleString()} entry examinations</strong></span><div className="bar-track"><div className="bar" style={{ width: `${100 * run.trie.entriesExamined / run.datasetSize}%` }} /></div></div></div>
      <p className="highlight-line">{run.entryExaminationReductionPercent.toFixed(1)}% fewer entry examinations <small>Trie node traversal is additional work, shown separately below.</small></p>
      <div className="table-scroll"><table><thead><tr><th>Measured work</th><th>Full scan</th><th>Trie</th></tr></thead><tbody><tr><th>Entries examined</th><td>{run.scan.entriesExamined}</td><td>{run.trie.entriesExamined}</td></tr><tr><th>Nodes visited</th><td>Not applicable</td><td>{run.trie.nodesVisited}</td></tr><tr><th>Search + ranking</th><td>{run.scan.durationMs.toFixed(3)} ms</td><td>{run.trie.durationMs.toFixed(3)} ms</td></tr></tbody></table></div><p className="muted">Index construction: {run.indexBuildMs.toFixed(3)} ms, excluded from search timing. Dataset generation and result verification are also excluded.</p></section> : <div className="empty-state"><h2>See the work behind the search.</h2><p>Run both algorithms against an identical, reproducible dataset. Every count and timing comes from actual execution.</p></div>}
    <aside className="note"><strong>Read the numbers honestly.</strong><p>Times vary with runtime, machine load, dataset and prefix. The Trie can do more work for broad or empty prefixes. Entry examinations and node visits are different units; this chart compares entries only. Both timings include ranking all matches.</p></aside>
  </div>;
}
