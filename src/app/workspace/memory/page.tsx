import { PageHeading } from "@/components/page-heading";
import { MemoryPanel, type Memory } from "@/components/memory-panel";
import { PrivateGate } from "@/components/private-gate";
import { categorySchema } from "@/lib/contracts";
import { currentUser, database } from "@/lib/db/server";
import { hasDatabaseConfig } from "@/lib/db/config";
import type { Category } from "@/lib/search/types";

export default async function MemoryPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string; category?: string }>;
}) {
  const user = await currentUser();
  let body;
  if (!user) body = <PrivateGate configured={hasDatabaseConfig()} />;
  else {
    const resolved = await searchParams;
    const raw = Number(resolved.offset ?? 0);
    const offset = Number.isSafeInteger(raw) && raw >= 0 && raw <= 100000 ? raw : 0;
    const parsedCategory = categorySchema.safeParse(resolved.category);
    const activeCategory: Category | "" = parsedCategory.success ? parsedCategory.data : "";

    const db = await database();
    let query = db
      .from("personal_memories")
      .select("*", { count: "exact" })
      .eq("user_id", user.id)
      .gt("expires_at", new Date().toISOString());
    if (activeCategory) {
      query = query.eq("category", activeCategory);
    }
    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + 19);

    body = error ? (
      <p className="notice">
        Memory storage is unavailable. Check the migration and database connection.
      </p>
    ) : (
      <MemoryPanel
        memories={data as Memory[]}
        total={count ?? 0}
        offset={offset}
        activeCategory={activeCategory}
      />
    );
  }
  return (
    <>
      <PageHeading eyebrow="YOUR CONTEXT, YOUR CONTROL" title="Personal Memory">
        Save searches explicitly. Keep shopping, food and music separate. Pause, edit or remove a
        memory whenever you choose.
      </PageHeading>
      {body}
      <aside className="note">
        <strong>Connected to the IntentFlow Chrome Extension</strong>
        <p>
          These controls manage your Supabase account storage under row-level security. The
          Manifest V3 Chrome extension in <code>extension/</code> stores memories locally first and
          synchronizes with this workspace when cloud sync is enabled.
        </p>
      </aside>
    </>
  );
}
