-- Supabase default privileges give `authenticated` ALL on new public tables;
-- reduce to exactly the set 0001_init.sql intends (defense in depth behind RLS).
revoke all on all tables in schema public from authenticated;
grant select on public.profiles to authenticated;
grant select, insert, delete on public.trips, public.places, public.place_comments, public.availability to authenticated;
grant select, insert, update, delete on public.place_votes to authenticated;
