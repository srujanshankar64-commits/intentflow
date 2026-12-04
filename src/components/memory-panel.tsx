"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { platformGroups, type MemoryRecord } from "@/lib/contracts";
import type { Category } from "@/lib/search/types";
import { requestJson } from "@/lib/api/client";

export type Memory = MemoryRecord;

export function MemoryPanel({
  memories,
  total,
  offset,
  activeCategory,
}: {
  memories: Memory[];
  total: number;
  offset: number;
  activeCategory: Category | "";
}) {
  const router = useRouter();
  const [category, setCategory] = useState<Category>("shopping");
  const [direction, setDirection] = useState<"forward" | "reverse">("forward");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [firstPlatform, secondPlatform] = platformGroups[category];
  const sourcePlatform = direction === "forward" ? firstPlatform : secondPlatform;
  const destinationPlatform = direction === "forward" ? secondPlatform : firstPlatform;

  async function mutate(url: string, method: string, body?: unknown) {
    setBusy(true);
    setMessage("");
    try {
      await requestJson(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      router.refresh();
      setMessage("Memory updated.");
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    if (
      await mutate("/api/v1/memories", "POST", {
        category,
        sourcePlatform,
        destinationPlatform,
        term: data.get("term"),
        retentionDays: Number(data.get("retention")),
        enabled: true,
      })
    ) {
      form.reset();
    }
  }

  function navigateFilter(nextCategory: string, nextOffset = 0) {
    const params = new URLSearchParams();
    if (nextCategory) params.set("category", nextCategory);
    if (nextOffset > 0) params.set("offset", String(nextOffset));
    const qs = params.toString();
    router.push(qs ? `/workspace/memory?${qs}` : "/workspace/memory");
  }

  return (
    <div className="stack">
      <form onSubmit={create} className="panel stack">
        <h2>Save a search intentionally.</h2>
        <div className="form-row">
          <label>
            Category
            <select
              value={category}
              onChange={e => {
                setCategory(e.target.value as Category);
                setDirection("forward");
              }}
            >
              {Object.keys(platformGroups).map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Direction
            <select
              value={direction}
              onChange={e => setDirection(e.target.value as "forward" | "reverse")}
            >
              <option value="forward">
                {firstPlatform} → {secondPlatform}
              </option>
              <option value="reverse">
                {secondPlatform} → {firstPlatform}
              </option>
            </select>
          </label>
          <label>
            Keep for
            <select name="retention" defaultValue="30">
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </select>
          </label>
        </div>
        <label>
          Search term
          <input
            name="term"
            required
            maxLength={256}
            placeholder="Something you want to find again"
          />
        </label>
        <button className="button primary" disabled={busy}>
          Save private memory
        </button>
      </form>

      <p role="status">{message}</p>

      <section className="panel">
        <div className="panel-top">
          <h2>Your memories</h2>
          <div className="button-group">
            <select
              aria-label="Filter memories by category"
              value={activeCategory}
              onChange={e => navigateFilter(e.target.value, 0)}
            >
              <option value="">All categories</option>
              <option value="shopping">shopping</option>
              <option value="food">food</option>
              <option value="music">music</option>
            </select>
            <span className="badge">{total} unexpired</span>
          </div>
        </div>

        {memories.length ? (
          memories.map(memory => (
            <article className="memory-row" key={memory.id}>
              <div>
                <strong>{memory.term}</strong>
                <p className="muted">
                  {memory.category} · {memory.source_platform} → {memory.destination_platform} ·{" "}
                  <span className="badge success">Synced with Supabase</span>
                </p>
                <small>
                  Expires {new Date(memory.expires_at).toISOString().slice(0, 10)} ·{" "}
                  {memory.enabled ? "Enabled" : "Paused"}
                  {memory.last_used_at
                    ? ` · Last used ${new Date(memory.last_used_at).toISOString().slice(0, 10)}`
                    : ""}
                </small>
              </div>
              <div className="button-group">
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => {
                    const updatedTerm = window.prompt("Update search term", memory.term);
                    if (updatedTerm && updatedTerm.trim() && updatedTerm.trim() !== memory.term) {
                      void mutate(`/api/v1/memories/${memory.id}`, "PATCH", {
                        term: updatedTerm.trim(),
                        expectedUpdatedAt: memory.updated_at,
                      });
                    }
                  }}
                >
                  Edit
                </button>
                <button
                  className="button subtle"
                  disabled={busy}
                  onClick={() =>
                    mutate(`/api/v1/memories/${memory.id}`, "PATCH", {
                      enabled: !memory.enabled,
                      expectedUpdatedAt: memory.updated_at,
                    })
                  }
                >
                  {memory.enabled ? "Pause" : "Enable"}
                </button>
                <button
                  className="text-button danger"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Delete “${memory.term}”?`)) {
                      void mutate(`/api/v1/memories/${memory.id}`, "DELETE");
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        ) : (
          <p className="empty-inline">
            No saved memories in this view. Create one above or enable cloud sync in the Chrome extension.
          </p>
        )}

        <div className="pagination">
          <button
            className="button subtle"
            disabled={offset === 0}
            onClick={() => navigateFilter(activeCategory, Math.max(0, offset - 20))}
          >
            Previous
          </button>
          <span>
            {total ? `${offset + 1}–${Math.min(total, offset + 20)}` : "0"} of {total}
          </span>
          <button
            className="button subtle"
            disabled={offset + 20 >= total}
            onClick={() => navigateFilter(activeCategory, offset + 20)}
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}
