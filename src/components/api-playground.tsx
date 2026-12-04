"use client";
import { useState } from "react";
export function ApiPlayground() {
  const [prefix, setPrefix] = useState("cam");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = `/api/v1/search?${new URLSearchParams({ prefix, limit: "5", offset: "0" })}`;
  async function execute(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { const response = await fetch(endpoint); setStatus(`${response.status} ${response.statusText}`); setBody(JSON.stringify(await response.json(), null, 2)); }
    catch { setStatus("Network error"); setBody("The server could not be reached."); }
    finally { setBusy(false); }
  }
  return <div className="stack"><form className="panel form-row" onSubmit={execute}><label>Prefix<input value={prefix} maxLength={256} onChange={e => setPrefix(e.target.value)} /></label><button className="button primary" disabled={busy}>{busy ? "Requesting…" : "Send request"}</button></form><div className="code-panel"><div className="panel-top"><span>GET {endpoint}</span><span role="status">{status || "Ready"}</span></div><pre tabIndex={0}>{body || "// Send a request to inspect the real API response."}</pre></div><h2>A small integration. A stable contract.</h2><pre className="panel" tabIndex={0}>{`const params = new URLSearchParams({ prefix: 'cam', limit: '5' });\nconst response = await fetch('/api/v1/search?' + params);\nconst data = await response.json();\nif (!response.ok) throw new Error(data.error.message);\nconsole.log(data.results, data.totalMatches, data.nextOffset);`}</pre></div>;
}
