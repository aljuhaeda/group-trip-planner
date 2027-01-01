-- RLS regression test. Run in the SQL editor (or MCP execute_sql) as postgres.
-- Everything happens in ONE transaction that ends in ROLLBACK, so nothing persists.
-- Denied UPDATE/DELETE under RLS is silent (0 rows), so those cases assert STATE afterwards.
-- Expected-error cases use the FAIL:-rethrow pattern. Any FAIL aborts with its message;
-- reaching the final SELECT means every case passed.
begin;

-- fixtures (as postgres, bypasses RLS): trip + place + comment all owned by senja
insert into public.trips (id, name, destination, created_by)
  select '00000000-0000-0000-0000-0000000000a1', 'rls-trip', 'x', id from public.profiles where username = 'senja';
insert into public.trips (id, name, destination, created_by)
  select '00000000-0000-0000-0000-0000000000a2', 'rls-trip-2', 'x', id from public.profiles where username = 'senja';
insert into public.places (id, trip_id, name, maps_url, created_by)
  select '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'p',
         'https://maps.app.goo.gl/abc', id from public.profiles where username = 'senja';
insert into public.place_comments (id, place_id, user_id, body)
  select '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', id, 'hi'
  from public.profiles where username = 'senja';

-- ===== as ombak (plain member) =====
select set_config('request.jwt.claims', json_build_object('sub',
  (select id from public.profiles where username = 'ombak'), 'role', 'authenticated')::text, true);
set local role authenticated;

-- self-promote (no UPDATE grant -> error or silent 0 rows; either way state must be unchanged)
do $$ begin
  begin update public.profiles set is_admin = true where username = 'ombak'; exception when others then null; end;
  if (select is_admin from public.profiles where username = 'ombak') then raise exception 'FAIL: self-promote'; end if;
end $$;

-- delete another user's comment
do $$ begin
  begin delete from public.place_comments where id = '00000000-0000-0000-0000-0000000000c1'; exception when others then null; end;
  if not exists (select 1 from public.place_comments where id = '00000000-0000-0000-0000-0000000000c1')
    then raise exception 'FAIL: deleted another user''s comment'; end if;
end $$;

-- non-creator, non-admin deletes a trip
do $$ begin
  begin delete from public.trips where id = '00000000-0000-0000-0000-0000000000a1'; exception when others then null; end;
  if not exists (select 1 from public.trips where id = '00000000-0000-0000-0000-0000000000a1')
    then raise exception 'FAIL: non-creator deleted trip'; end if;
end $$;

-- place created_by = someone else
do $$ begin
  insert into public.places (trip_id, name, maps_url, created_by)
    select '00000000-0000-0000-0000-0000000000a1', 'x', 'https://maps.app.goo.gl/abc', id from public.profiles where username = 'senja';
  raise exception 'FAIL: inserted place as another user';
exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end $$;

-- vote as someone else
do $$ begin
  insert into public.place_votes (place_id, user_id, value)
    select '00000000-0000-0000-0000-0000000000b1', id, 1 from public.profiles where username = 'senja';
  raise exception 'FAIL: voted as another user';
exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end $$;

-- vote value 2
do $$ begin
  insert into public.place_votes (place_id, value) values ('00000000-0000-0000-0000-0000000000b1', 2);
  raise exception 'FAIL: vote value 2 accepted';
exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end $$;

-- evil maps_url
do $$ begin
  insert into public.places (trip_id, name, maps_url) values ('00000000-0000-0000-0000-0000000000a1', 'x', 'https://google.evil.com/');
  raise exception 'FAIL: evil maps_url accepted';
exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end $$;

-- positive: ombak can insert+switch+remove own vote
insert into public.place_votes (place_id, value) values ('00000000-0000-0000-0000-0000000000b1', 1);
update public.place_votes set value = -1 where place_id = '00000000-0000-0000-0000-0000000000b1';
do $$ begin
  if (select value from public.place_votes where place_id = '00000000-0000-0000-0000-0000000000b1') <> -1
    then raise exception 'FAIL: vote switch'; end if;
end $$;
delete from public.place_votes where place_id = '00000000-0000-0000-0000-0000000000b1';
do $$ begin
  if exists (select 1 from public.place_votes where place_id = '00000000-0000-0000-0000-0000000000b1')
    then raise exception 'FAIL: own vote not deleted'; end if;
end $$;

-- ===== as senja (creator): can delete own comment =====
reset role;
select set_config('request.jwt.claims', json_build_object('sub',
  (select id from public.profiles where username = 'senja'), 'role', 'authenticated')::text, true);
set local role authenticated;
delete from public.place_comments where id = '00000000-0000-0000-0000-0000000000c1';
do $$ begin
  if exists (select 1 from public.place_comments where id = '00000000-0000-0000-0000-0000000000c1')
    then raise exception 'FAIL: creator could not delete own comment'; end if;
end $$;

-- ===== as kopi (admin): can delete someone else's trip =====
reset role;
select set_config('request.jwt.claims', json_build_object('sub',
  (select id from public.profiles where username = 'kopi'), 'role', 'authenticated')::text, true);
set local role authenticated;
delete from public.trips where id = '00000000-0000-0000-0000-0000000000a2';
do $$ begin
  if exists (select 1 from public.trips where id = '00000000-0000-0000-0000-0000000000a2')
    then raise exception 'FAIL: admin could not delete trip'; end if;
end $$;

-- ===== anon: locked out =====
reset role;
set local role anon;
do $$ begin
  perform 1 from public.trips;
  if found then raise exception 'FAIL: anon read trips'; end if;
exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end $$;

reset role;
-- only kopi is admin
do $$ begin
  if (select array_agg(username order by username) from public.profiles where is_admin) is distinct from array['kopi']
    then raise exception 'FAIL: unexpected admin set'; end if;
end $$;

rollback;
select 'ALL RLS CASES PASSED' as result;
