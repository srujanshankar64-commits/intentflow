import { PageHeading } from "@/components/page-heading";
import { SynonymPanel, type Suggestion } from "@/components/synonym-panel";
import { PrivateGate } from "@/components/private-gate";
import { currentUser, database } from "@/lib/db/server";
import { hasDatabaseConfig } from "@/lib/db/config";
export default async function SynonymsPage() {
  const user = await currentUser();
  let body;
  if (!user) body = <PrivateGate configured={hasDatabaseConfig()} />;
  else {
    const db = await database();
    const { data, error } = await db.from("synonym_suggestions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
    body = error ? <p className="notice">The review queue could not be loaded. Check the database connection and migration.</p> : <SynonymPanel suggestions={data as Suggestion[]} configured={Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL)} />;
  }
  return <><PageHeading eyebrow="A VOCABULARY YOU CAN TRUST" title="Synonym Management">Discover candidate terms, then review them deliberately. No AI suggestion changes your index without a reviewed publishing workflow.</PageHeading>{body}</>;
}
