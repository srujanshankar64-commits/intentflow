import { PageHeading } from "@/components/page-heading";
import { ApiPlayground } from "@/components/api-playground";

export default function DeveloperPage() {
  return (
    <>
      <PageHeading eyebrow="BUILD WITH INTENTFLOW" title="API Playground">
        Send real API requests across search, discovery, benchmarks, intent retrieval and personal
        memories. Inspect full responses, then bring the contract into your own application.
      </PageHeading>
      <ApiPlayground />
      <section className="panel api-reference">
        <h2>v1 API Contract Summary</h2>
        <dl>
          <dt>GET /search</dt>
          <dd>
            Strict Trie prefix search. Parameters: <code>prefix</code> (0–256 chars),{" "}
            <code>offset</code>, <code>limit</code> (1–100). Returns ranked matches,{" "}
            <code>totalMatches</code>, <code>nextOffset</code>, and measured traversal metadata.
          </dd>
          <dt>GET /discover</dt>
          <dd>
            Category-aware token &amp; approved-synonym discovery plus bounded typo{" "}
            <code>corrections</code>. Supports <code>category</code> and{" "}
            <code>personal=true</code> (authenticated).
          </dd>
          <dt>POST /benchmark</dt>
          <dd>
            Compares full scan vs Trie on an identical synthetic dataset (100, 1000, 10000, 50000)
            and verifies exact result equivalence.
          </dd>
          <dt>POST /ai/intent</dt>
          <dd>
            Interprets natural language into structured category, terms, and optional{" "}
            <code>maxPriceInr</code> via server-side Gemini (when configured) or deterministic local
            rules.
          </dd>
          <dt>GET/POST/PATCH/DELETE /memories</dt>
          <dd>
            Owner-scoped personal memories with category isolation, idempotent{" "}
            <code>clientId</code> creates, optimistic <code>expectedUpdatedAt</code> conflict
            checks, and extension CORS allowlist via <code>EXTENSION_ORIGINS</code>.
          </dd>
          <dt>errors</dt>
          <dd>
            Consistent <code>{`{ version: "1", error: { code, message } }`}</code> envelope with
            strict 400/401/403/404/409/413/415/429/502/503/504 status codes.
          </dd>
        </dl>
        <a
          className="text-link"
          href="https://github.com/srujanshankar64-commits/intentflow/blob/main/docs/API.md"
        >
          Read the versioned API documentation
        </a>
      </section>
    </>
  );
}
