import { writeFileSync } from "node:fs";
import { demoCatalogue } from "../src/lib/search/catalogue";
const sql = (value: string) => `'${value.replaceAll("'", "''")}'`;
const rows = demoCatalogue.map(e => `(${sql(e.id)}, ${sql(e.text)}, ${e.popularity}, ${sql(e.category)}, ARRAY[${e.tags.map(sql).join(",")}], true)`);
writeFileSync("supabase/seed.sql", `-- Demonstration catalogue. Popularity values are illustrative ranking weights.\n-- Preserve any existing catalogue edits when rerunning.\ninsert into public.search_entries (id, display_text, popularity, category, tags, is_public) values\n${rows.join(",\n")}\non conflict (id) do nothing;\n`);
