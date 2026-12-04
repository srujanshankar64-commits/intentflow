alter table public.search_entries add column price_inr numeric(12,2) check(price_inr >= 0);
comment on column public.search_entries.price_inr is 'Illustrative demo INR price, not external inventory';
update public.search_entries set price_inr = case display_text when 'Running shoes' then 1799 when 'Wireless headphones' then 1499 when 'Canvas backpack' then 1299 when 'Camera bag' then 899 else null end where id::text like '00000000-0000-4000-8000-%';
alter table public.synonym_suggestions add column category text check(category in ('shopping','food','music'));
-- Legacy suggestions require category review before use; preserve their records.
create unique index synonyms_unique_mapping on public.synonym_suggestions(user_id,category,lower(btrim(original_term)),lower(btrim(proposed_synonym)));
alter table public.synonym_suggestions add constraint synonyms_distinct check(lower(btrim(original_term)) <> lower(btrim(proposed_synonym)));
alter table public.search_events add column event_type text not null default 'search' check(event_type in ('search','selection'));
alter table public.search_events add column entry_id uuid references public.search_entries(id) on delete set null;
create index search_events_entry_idx on public.search_events(entry_id);
create index search_events_activity_idx on public.search_events(user_id,event_type,created_at desc);
create function public.intentflow_ranking_signals() returns table(entry_id uuid,selections bigint,last_selected timestamptz)
language sql stable security invoker set search_path='' as $$
 select e.entry_id,count(*),max(e.created_at) from public.search_events e where e.user_id=(select auth.uid()) and e.event_type='selection' and e.created_at>now()-interval '30 days' group by e.entry_id;
$$;
create function public.intentflow_analytics() returns table(event_type text,events bigint,average_ms double precision)
language sql stable security invoker set search_path='' as $$
 select e.event_type,count(*),avg(e.duration_ms) from public.search_events e where e.user_id=(select auth.uid()) and e.created_at>now()-interval '30 days' group by e.event_type;
$$;
revoke all on function public.intentflow_ranking_signals(),public.intentflow_analytics() from public,anon;
grant execute on function public.intentflow_ranking_signals(),public.intentflow_analytics() to authenticated;
