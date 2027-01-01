create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  destination text not null check (char_length(destination) between 1 and 60),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  maps_url text not null check (char_length(maps_url) <= 500
    and maps_url ~ '^https://(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?)/'),
  note text check (char_length(note) <= 500),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.place_votes (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (place_id, user_id)
);

create table public.place_comments (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  rating smallint check (rating between 1 and 5),
  created_at timestamptz not null default now()
);

create table public.availability (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day date not null,
  primary key (trip_id, user_id, day)
);

-- signup trigger: username comes from the email, never from user metadata
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null or new.email !~ '^[a-z0-9_]{3,20}@cileuptrip\.invalid$' then
    raise exception 'invalid account email';   -- also blocks anonymous/OAuth users
  end if;
  insert into public.profiles (id, username) values (new.id, split_part(new.email, '@', 1));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- RLS on
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.places enable row level security;
alter table public.place_votes enable row level security;
alter table public.place_comments enable row level security;
alter table public.availability enable row level security;

-- grants: anon locked out at grant level too; profiles has NO write grant/policy (nobody self-promotes)
revoke all on all tables in schema public from anon;
grant select on public.profiles to authenticated;
grant select, insert, delete on public.trips, public.places, public.place_comments, public.availability to authenticated;
grant select, insert, update, delete on public.place_votes to authenticated;

-- policies: all logged-in users read everything
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy trips_read on public.trips for select to authenticated using (true);
create policy places_read on public.places for select to authenticated using (true);
create policy votes_read on public.place_votes for select to authenticated using (true);
create policy comments_read on public.place_comments for select to authenticated using (true);
create policy avail_read on public.availability for select to authenticated using (true);

-- inserts: only as yourself
create policy trips_insert on public.trips for insert to authenticated with check (created_by = auth.uid());
create policy places_insert on public.places for insert to authenticated with check (created_by = auth.uid());
create policy votes_insert on public.place_votes for insert to authenticated with check (user_id = auth.uid());
create policy comments_insert on public.place_comments for insert to authenticated with check (user_id = auth.uid());
create policy avail_insert on public.availability for insert to authenticated with check (user_id = auth.uid());

-- vote switching (upsert ▲→▼ needs UPDATE)
create policy votes_update on public.place_votes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- deletes: own rows; trip creator or admin for trips; admin can also clean up places/comments
create policy trips_delete on public.trips for delete to authenticated using (created_by = auth.uid() or public.is_admin());
create policy places_delete on public.places for delete to authenticated using (created_by = auth.uid() or public.is_admin());
create policy votes_delete on public.place_votes for delete to authenticated using (user_id = auth.uid());
create policy comments_delete on public.place_comments for delete to authenticated using (user_id = auth.uid() or public.is_admin());
create policy avail_delete on public.availability for delete to authenticated using (user_id = auth.uid());
