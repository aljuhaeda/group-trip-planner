-- Invented users, real public places. Run by scripts/demo.mjs as the database owner, after the users exist.
create temp view who as select username, id from public.profiles;

insert into public.trips (name, destination, created_by, created_at)
select t.name, t.destination, who.id, now() - t.age
from (values
  ('Long weekend in Yogyakarta', 'Yogyakarta', 'senja', interval '1 day'),
  ('Lake Toba road trip', 'Samosir, North Sumatra', 'rimba', interval '2 days')
) as t (name, destination, by, age)
join who on who.username = t.by;

insert into public.places (trip_id, name, maps_url, note, created_by, created_at)
select trips.id, p.name, 'https://www.google.com/maps/search/?api=1&query=' || p.query, p.note, who.id, now() - p.age
from (values
  ('Yogyakarta', 'Prambanan Temple', 'Prambanan+Temple', 'Go late in the afternoon for the light.', 'senja', interval '9 hours'),
  ('Yogyakarta', 'Jalan Malioboro', 'Jalan+Malioboro+Yogyakarta', 'Street food in the evening, and easy to reach by train.', 'ombak', interval '8 hours'),
  ('Yogyakarta', 'Parangtritis Beach', 'Parangtritis+Beach', null, 'awan', interval '7 hours'),
  ('Yogyakarta', 'Taman Sari', 'Taman+Sari+Yogyakarta', 'The old water castle. We can walk there from the Kraton.', 'pelita', interval '6 hours'),
  ('Samosir, North Sumatra', 'Tomok', 'Tomok+Samosir', 'Start here after the ferry.', 'rimba', interval '5 hours'),
  ('Samosir, North Sumatra', 'Holbung Hill', 'Bukit+Holbung+Samosir', 'For the view over the lake.', 'kopi', interval '4 hours')
) as p (destination, name, query, note, by, age)
join public.trips on trips.destination = p.destination
join who on who.username = p.by;

insert into public.place_votes (place_id, user_id, value)
select places.id, who.id, v.value
from (values
  ('Prambanan Temple', '{kopi,senja,ombak,awan,pelita}'::text[], 1),
  ('Jalan Malioboro', '{senja,ombak,rimba}', 1),
  ('Taman Sari', '{pelita,awan,senja}', 1),
  ('Taman Sari', '{rimba}', -1),
  ('Parangtritis Beach', '{awan}', 1),
  ('Parangtritis Beach', '{kopi,pelita}', -1),
  ('Tomok', '{rimba,senja}', 1),
  ('Holbung Hill', '{kopi,rimba,awan}', 1)
) as v (place, voters, value)
join public.places on places.name = v.place
join who on who.username = any (v.voters);

insert into public.place_comments (place_id, user_id, body, rating, created_at)
select places.id, who.id, c.body, c.rating, now() - c.age
from (values
  ('Prambanan Temple', 'ombak', 'Yes! Can we stay until sunset?', 5, interval '3 hours'),
  ('Prambanan Temple', 'pelita', 'Fine by me, as long as we eat first.', 4, interval '2 hours'),
  ('Jalan Malioboro', 'rimba', 'Too crowded on a Saturday. Friday night maybe?', 3, interval '2 hours'),
  ('Parangtritis Beach', 'kopi', 'A bit far for a short trip.', null, interval '1 hour')
) as c (place, by, body, rating, age)
join public.places on places.name = c.place
join who on who.username = c.by;

-- Free days in the next eight weeks: everyone on the second weekend, five people or fewer on the others.
-- "every" spreads the rest; null means only that second weekend.
insert into public.availability (trip_id, user_id, day)
select trips.id, who.id, d.day
from public.trips
cross join (values ('kopi', 2), ('senja', 1), ('ombak', 1), ('rimba', 3), ('awan', 2), ('pelita', null)) as f (name, every)
join who on who.username = f.name
cross join lateral (
  select (date_trunc('week', current_date)::date + 7 * week + dow) as day, week, dow
  from generate_series(0, 7) as week, generate_series(4, 6) as dow
) as d
where d.day >= current_date
  and ((d.week = 1 and d.dow >= 5) or ((d.week + d.dow) % f.every = 0 and (d.dow >= 5 or f.every = 1)));

drop view who;
