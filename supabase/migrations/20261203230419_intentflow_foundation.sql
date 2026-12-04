-- IntentFlow Prompt 1: owner-scoped records; the catalogue alone is public.
create table public.search_entries (
  id uuid primary key default gen_random_uuid(),
  display_text text not null check (length(btrim(display_text)) between 1 and 256),
  normalized_text text generated always as (lower(regexp_replace(btrim(normalize(display_text, NFKC)), '\s+', ' ', 'g'))) stored,
  popularity integer not null default 0 check (popularity >= 0),
  category text not null check (category in ('shopping', 'food', 'music')),
  tags text[] not null default '{}',
  is_public boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index search_entries_prefix_idx on public.search_entries (normalized_text text_pattern_ops) where is_public;

create table public.search_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Deliberately NULL in Prompt 1: opt-in metadata only, no query history.
  query text check (query is null),
  method text not null check (method in ('trie', 'full_scan')),
  result_count integer not null check (result_count >= 0),
  nodes_visited integer not null check (nodes_visited >= 0),
  entries_examined integer not null check (entries_examined >= 0),
  duration_ms double precision not null check (duration_ms >= 0 and duration_ms < 'Infinity'::float8),
  created_at timestamptz not null default now()
);
create index search_events_owner_date_idx on public.search_events (user_id, created_at desc);

create table public.synonym_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  original_term text not null check (length(btrim(original_term)) between 1 and 80),
  proposed_synonym text not null check (length(btrim(proposed_synonym)) between 1 and 80),
  source text not null check (source in ('gemini', 'manual')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create index synonym_suggestions_owner_status_idx on public.synonym_suggestions (user_id, status);

create table public.personal_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('shopping', 'food', 'music')),
  source_platform text not null, destination_platform text not null,
  term text not null check (length(btrim(term)) between 1 and 256),
  enabled boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz not null default (now() + interval '30 days'),
  check (expires_at > created_at and expires_at <= created_at + interval '90 days'),
  check (source_platform <> destination_platform),
  check (
    (category = 'shopping' and source_platform in ('amazon','flipkart') and destination_platform in ('amazon','flipkart')) or
    (category = 'food' and source_platform in ('swiggy','zomato') and destination_platform in ('swiggy','zomato')) or
    (category = 'music' and source_platform in ('youtube-music','spotify') and destination_platform in ('youtube-music','spotify'))
  )
);
create index personal_memories_owner_date_idx on public.personal_memories (user_id, created_at desc, id);
create index personal_memories_expiry_idx on public.personal_memories (expires_at);

create function public.intentflow_updated_at() returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
revoke all on function public.intentflow_updated_at() from public, anon, authenticated;
create trigger search_entries_updated before update on public.search_entries for each row execute function public.intentflow_updated_at();
create trigger memories_updated before update on public.personal_memories for each row execute function public.intentflow_updated_at();

alter table public.search_entries enable row level security;
alter table public.search_events enable row level security;
alter table public.synonym_suggestions enable row level security;
alter table public.personal_memories enable row level security;

revoke all on public.search_entries, public.search_events, public.synonym_suggestions, public.personal_memories from anon, authenticated;
grant select on public.search_entries to anon, authenticated;
grant select, insert, delete on public.search_events to authenticated;
grant select, insert, update, delete on public.synonym_suggestions, public.personal_memories to authenticated;

create policy catalogue_public_read on public.search_entries for select to anon, authenticated using (is_public);
create policy events_owner_read on public.search_events for select to authenticated using ((select auth.uid()) = user_id);
create policy events_owner_insert on public.search_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy events_owner_delete on public.search_events for delete to authenticated using ((select auth.uid()) = user_id);
create policy synonyms_owner_read on public.synonym_suggestions for select to authenticated using ((select auth.uid()) = user_id);
create policy synonyms_owner_insert on public.synonym_suggestions for insert to authenticated with check ((select auth.uid()) = user_id and status = 'pending');
create policy synonyms_owner_update on public.synonym_suggestions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy synonyms_owner_delete on public.synonym_suggestions for delete to authenticated using ((select auth.uid()) = user_id);
create policy memories_owner_read on public.personal_memories for select to authenticated using ((select auth.uid()) = user_id);
create policy memories_owner_insert on public.personal_memories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy memories_owner_update on public.personal_memories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy memories_owner_delete on public.personal_memories for delete to authenticated using ((select auth.uid()) = user_id);
