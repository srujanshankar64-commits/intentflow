import { PageHeading } from "@/components/page-heading";
import { AiPanel } from "@/components/ai-panel";
import { PrivateGate } from "@/components/private-gate";
import { currentUser } from "@/lib/db/server";
import { hasDatabaseConfig } from "@/lib/db/config";
export default async function IntentPage() { const user = await currentUser(); return <><PageHeading eyebrow="MEANING, THEN MATCHING" title="AI Intent Search">Describe what you need. Gemini interprets the request; deterministic catalogue retrieval finds the actual records.</PageHeading>{user ? <AiPanel configured={Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL)} /> : <PrivateGate configured={hasDatabaseConfig()} />}<aside className="note"><strong>Grounded by design</strong><p>AI returns only a category and search concepts. Every result comes from the catalogue. Ordinary autocomplete never calls AI.</p></aside></>; }
