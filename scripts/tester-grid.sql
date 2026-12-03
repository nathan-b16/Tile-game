-- Tester grid: who opened the app on which day (UTC days), from public.checkins.
-- Paste into Supabase → SQL Editor and Run. Read-only: changes nothing.
--
-- "grid" reads oldest → newest, one mark per day for the last 14 days: ■ = played, · = didn't.
-- Guests have no name; they show as "(guest)" plus the start of their id.

with days as (
  select d::date as day
  from generate_series((now() at time zone 'utc')::date - 13, (now() at time zone 'utc')::date, interval '1 day') d
),
players as (
  select u.id,
         coalesce(p.display_name, '(guest) ' || left(u.id::text, 8)) as name,
         u.email,
         u.created_at::date as joined
  from auth.users u
  left join public.profiles p on p.id = u.id
  where exists (select 1 from public.checkins c where c.user_id = u.id)
)
select pl.name,
       pl.email,
       pl.joined,
       string_agg(case when c.user_id is null then '·' else '■' end, '' order by d.day) as grid,
       count(c.user_id) as days_played,
       (select max(day) from public.checkins where user_id = pl.id) as last_day
from players pl
cross join days d
left join public.checkins c on c.user_id = pl.id and c.day = d.day
group by pl.id, pl.name, pl.email, pl.joined
order by days_played desc, last_day desc;

-- Players per day (for the production application). Run on its own: select just these lines.
-- select day, count(*) as players from public.checkins group by day order by day desc;
