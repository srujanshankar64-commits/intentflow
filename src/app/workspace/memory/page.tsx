import { PageHeading } from "@/components/page-heading";
import { MemoryPanel, type Memory } from "@/components/memory-panel";
import { PrivateGate } from "@/components/private-gate";
import { currentUser, database } from "@/lib/db/server";
import { hasDatabaseConfig } from "@/lib/db/config";
export default async function MemoryPage({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const user = await currentUser();
  let body;
  if (!user) body = <PrivateGate configured={hasDatabaseConfig()} />;
  else {
    const raw = Number((await searchParams).offset ?? 0);
    const offset = Number.isSafeInteger(raw) && raw >= 0 && raw <= 100000 ? raw : 0;
    const db = await database();
    const { data, error, count } = await db.from("personal_memories").select("*", { count: "exact" }).eq("user_id", user.id).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).order("id").range(offset, offset + 19);
    body = error ? <p className="notice">Memory storage is unavailable. Check the migration and database connection.</p> : <MemoryPanel memories={data as Memory[]} total={count ?? 0} offset={offset} />;
  }
  return <><PageHeading eyebrow="YOUR CONTEXT, YOUR CONTROL" title="Personal Memory">Save searches explicitly. Keep shopping, food and music separate. Pause or remove a memory whenever you choose.</PageHeading>{body}<aside className="note"><strong>The extension comes next.</strong><p>These controls manage account storage. Automatic capture and cross-platform suggestions are not active. Prompt 3 will add an opt-in, local-first Chrome extension. Expired records are excluded from the API; scheduled physical deletion is a Prompt 2 task.</p></aside></>;
}
