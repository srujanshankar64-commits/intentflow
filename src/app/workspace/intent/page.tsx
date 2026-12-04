import { PageHeading } from "@/components/page-heading";
import { AiPanel } from "@/components/ai-panel";



export default async function IntentPage() {  return <><PageHeading eyebrow="MEANING, THEN MATCHING" title="AI Intent Search">Describe what you need. Gemini interprets the request; deterministic catalogue retrieval finds the actual records.</PageHeading><AiPanel configured={Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL)} /><aside className="note"><strong>Grounded by design</strong><p>AI returns only a category and search concepts. Every result comes from the catalogue. Ordinary autocomplete never calls AI.</p></aside></>; }
