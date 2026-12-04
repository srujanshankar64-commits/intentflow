# Database foundation

Existing project: `intentflow` / `lmfgdwiqmzrntpcgrixv`. No new project was created.

Migration `20261203230419_intentflow_foundation.sql` was applied through the connected Supabase integration on 2026-12-04 IST. The local migration timestamp matches the confirmed remote migration version. The CLI originally generated the file; it was renamed to the remote assigned version after application.

Tables: `search_entries`, `search_events`, `synonym_suggestions`, `personal_memories`. User ownership references `auth.users(id)` with cascading deletion; no unnecessary workspace permission system is introduced. All four public tables have RLS. Only `is_public` catalogue rows permit anonymous reads. No anonymous writes are granted. Private reads/writes use owner policies; updates check both existing and new ownership. The generated normalized text column, constraints, timestamps and indexes are defined in the migration.

`supabase/seed.sql` was applied and creates 30 explicitly illustrative catalogue entries. Its ranking scores are seed weights, not observed popularity. It is repeatable and preserves existing IDs. Regenerate after editing the canonical TypeScript catalogue with `npm run db:seed:generate`.

The existing remote project is already migrated. Do not apply the same CREATE TABLE script a second time. For a different database, use the Supabase SQL editor to run the migration, then seed; or use the Supabase CLI with your securely authenticated account:

```powershell
npx supabase login
npx supabase link --project-ref lmfgdwiqmzrntpcgrixv
npx supabase migration list
npx supabase db push
```

Review the target and migration history before pushing. Never place database credentials in Git. No service-role credential is needed for the Next.js app.

Verification: the rollback-only `supabase/tests/rls.sql` creates two test identities, checks read isolation, denied cross-owner writes/deletion/reassignment, permitted owner updates, rejected category mixing, public catalogue reads and denied anonymous private access. It was executed successfully and rolled back. Security advisor returned zero findings. Expiry currently filters API responses; physical deletion must be scheduled in Prompt 2. Query text is constrained to NULL in search events.
