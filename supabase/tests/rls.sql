-- Run through a trusted SQL connection. All fixtures roll back, including auth users.
begin;
insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111','rls-a@example.invalid'), ('22222222-2222-4222-8222-222222222222','rls-b@example.invalid');
insert into public.personal_memories (id,user_id,category,source_platform,destination_platform,term) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','shopping','amazon','flipkart','rls-test-a'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','food','swiggy','zomato','rls-test-b');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
do $$ declare affected integer; begin
  if (select count(*) from public.personal_memories) <> 1 then raise exception 'RLS read isolation failed'; end if;
  update public.personal_memories set enabled = false where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Cross-user update allowed'; end if;
  delete from public.personal_memories where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Cross-user delete allowed'; end if;
  update public.personal_memories set enabled = false where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if not found then raise exception 'Owner update failed'; end if;
  begin
    update public.personal_memories set user_id = '22222222-2222-4222-8222-222222222222' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    raise exception 'Owner reassignment allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.personal_memories (user_id,category,source_platform,destination_platform,term) values ('22222222-2222-4222-8222-222222222222','shopping','amazon','flipkart','bad');
    raise exception 'Cross-user insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.personal_memories (user_id,category,source_platform,destination_platform,term) values ('11111111-1111-4111-8111-111111111111','shopping','amazon','spotify','bad');
    raise exception 'Cross-category insert allowed';
  exception when check_violation then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  if (select count(*) from public.search_entries where is_public) < 1 then raise exception 'Public catalogue unreadable'; end if;
  begin perform * from public.personal_memories; raise exception 'Anonymous memory read allowed'; exception when insufficient_privilege then null; end;
  begin update public.search_entries set popularity=999; raise exception 'Anonymous catalogue update allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'RLS ownership, category constraints and public access checks passed' as result;
rollback;
