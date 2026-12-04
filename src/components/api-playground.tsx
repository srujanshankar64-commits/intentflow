"use client";
import { useState } from "react";

type EndpointKey = "search" | "discover" | "benchmark" | "intent" | "memories" | "config";

const ENDPOINT_PRESETS: Record<
  EndpointKey,
  { label: string; method: "GET" | "POST"; path: string; defaultBody: string; note: string }
> = {
  search: {
    label: "GET /api/v1/search — Strict Trie autocomplete",
    method: "GET",
    path: "/api/v1/search?prefix=cam&limit=5&offset=0",
    defaultBody: "",
    note: "Public endpoint. Returns ranked prefix matches and real Trie traversal metrics.",
  },
  discover: {
    label: "GET /api/v1/discover — Category-aware & typo discovery",
    method: "GET",
    path: "/api/v1/discover?prefix=shoes&category=shopping&limit=5",
    defaultBody: "",
    note: "Supports category filtering, approved synonyms (with personal=true) and bounded typo suggestions.",
  },
  benchmark: {
    label: "POST /api/v1/benchmark — Full scan vs Trie",
    method: "POST",
    path: "/api/v1/benchmark",
    defaultBody: JSON.stringify({ prefix: "cam", size: 10000 }, null, 2),
    note: "Sizes: 100, 1000, 10000, or 50000. Verifies result equivalence.",
  },
  intent: {
    label: "POST /api/v1/ai/intent — Structured intent retrieval",
    method: "POST",
    path: "/api/v1/ai/intent",
    defaultBody: JSON.stringify({ query: "running shoes under ₹2,000" }, null, 2),
    note: "Uses server-side Gemini when configured (authenticated), or deterministic local rules.",
  },
  memories: {
    label: "GET /api/v1/memories — Private personal memories",
    method: "GET",
    path: "/api/v1/memories?limit=10&offset=0",
    defaultBody: "",
    note: "Requires website sign-in cookie or Authorization: Bearer token.",
  },
  config: {
    label: "GET /api/v1/config — Public configuration status",
    method: "GET",
    path: "/api/v1/config",
    defaultBody: "",
    note: "Public status endpoint used by the Chrome extension to discover Supabase public settings.",
  },
};

export function ApiPlayground() {
  const [presetKey, setPresetKey] = useState<EndpointKey>("search");
  const [path, setPath] = useState(ENDPOINT_PRESETS.search.path);
  const [bodyInput, setBodyInput] = useState(ENDPOINT_PRESETS.search.defaultBody);
  const [responseBody, setResponseBody] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const preset = ENDPOINT_PRESETS[presetKey];

  function selectPreset(nextKey: EndpointKey) {
    setPresetKey(nextKey);
    setPath(ENDPOINT_PRESETS[nextKey].path);
    setBodyInput(ENDPOINT_PRESETS[nextKey].defaultBody);
    setStatus("");
    setResponseBody("");
  }

  async function execute(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const target = path.startsWith("/api/v1/") ? path : `/api/v1/${path.replace(/^\/+/, "")}`;
      const response = await fetch(target, {
        method: preset.method,
        ...(preset.method === "POST"
          ? { headers: { "Content-Type": "application/json" }, body: bodyInput }
          : {}),
      });
      setStatus(`${response.status} ${response.statusText}`);
      const text = await response.text();
      try {
        setResponseBody(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setResponseBody(text || "(empty body)");
      }
    } catch {
      setStatus("Network error");
      setResponseBody("The server could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <form className="panel stack" onSubmit={execute}>
        <div className="form-row">
          <label>
            Endpoint preset
            <select value={presetKey} onChange={e => selectPreset(e.target.value as EndpointKey)}>
              {Object.entries(ENDPOINT_PRESETS).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button className="button primary" disabled={busy}>
            {busy ? "Requesting…" : `Send ${preset.method}`}
          </button>
        </div>

        <label>
          Request URL
          <input value={path} maxLength={512} onChange={e => setPath(e.target.value)} />
        </label>

        {preset.method === "POST" && (
          <label>
            JSON body
            <textarea
              value={bodyInput}
              rows={4}
              onChange={e => setBodyInput(e.target.value)}
            />
          </label>
        )}

        <p className="muted">{preset.note}</p>
      </form>

      <div className="code-panel">
        <div className="panel-top">
          <span>
            {preset.method} {path}
          </span>
          <span role="status">{status || "Ready"}</span>
        </div>
        <pre tabIndex={0}>
          {responseBody || "// Send a request to inspect the real API response."}
        </pre>
      </div>

      <h2>A small integration. A stable contract.</h2>
      <pre className="panel" tabIndex={0}>{`const params = new URLSearchParams({ prefix: 'cam', limit: '5' });
const response = await fetch('/api/v1/search?' + params);
const data = await response.json();
if (!response.ok) throw new Error(data.error.message);
console.log(data.results, data.totalMatches, data.nextOffset);`}</pre>
    </div>
  );
}
