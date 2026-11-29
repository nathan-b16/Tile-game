-- Daily puzzle and streaks (docs/roadmap-features-and-engineering.md, A1).
-- The board itself isn't stored: the `daily` Edge Function rebuilds it from the day and a
-- secret (src/daily.ts + src/game.ts, copied to supabase/functions/_shared).

-- When a player first opened today's puzzle (time starts here; one scored try per day).
create table public.daily_starts (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  started_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Scored results, one per player per day. Checked by the server.
create table public.daily_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  correct int not null,
  total int not null,
  ms int not null,               -- server-measured: from opening the puzzle to submitting
  stars int not null check (stars between 0 and 3),
  offline boolean not null default false,
  submitted_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index daily_results_board on public.daily_results (day, correct desc, ms asc);

-- Streaks: days in a row the player finished the Daily puzzle. Shields cover missed days.
create table public.streaks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  current int not null default 0,
  best int not null default 0,
  last_day date,
  shields int not null default 0 check (shields between 0 and 2)
);

alter table public.daily_starts enable row level security;
alter table public.daily_results enable row level security;
alter table public.streaks enable row level security;
create policy "own daily results" on public.daily_results for select using (user_id = auth.uid());
create policy "own streak" on public.streaks for select using (user_id = auth.uid());
revoke insert, update, delete on public.daily_starts, public.daily_results, public.streaks from anon, authenticated;
alter publication supabase_realtime add table public.streaks;

-- Settings: streak reward (10 stars every 7 days, decided 2026-11-29) and the shield limit.
insert into public.settings (key, value) values
  ('streak_reward', '{"every": 7, "stars": 10}'),
  ('max_shields', '2');

-- Save a finished Daily puzzle and update the streak. Called by the `daily` function only.
-- Returns the streak after this day, shields used, and any reward given.
create function public.record_daily(p_user uuid, p_day date, p_correct int, p_total int, p_ms int, p_stars int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.streaks;
  gap int;
  used int := 0;
  cur int;
  reward jsonb;
  stars_reward int := 0;
begin
  insert into public.daily_results (user_id, day, correct, total, ms, stars)
  values (p_user, p_day, p_correct, p_total, p_ms, p_stars)
  on conflict (user_id, day) do nothing;
  if not found then return jsonb_build_object('duplicate', true); end if;

  insert into public.streaks (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into s from public.streaks where user_id = p_user for update;

  gap := case when s.last_day is null then null else p_day - s.last_day end;
  if gap is null then
    cur := 1;
  elsif gap <= 0 then
    cur := s.current;                      -- same day again (shouldn't happen)
  elsif gap = 1 then
    cur := s.current + 1;                  -- played yesterday
  elsif gap - 1 <= s.shields then
    used := gap - 1;                       -- missed days covered by shields
    cur := s.current + 1;
  else
    cur := 1;                              -- streak broken
  end if;

  update public.streaks
    set current = cur, best = greatest(best, cur), last_day = greatest(coalesce(last_day, p_day), p_day), shields = shields - used
    where user_id = p_user
    returning * into s;

  select value into reward from public.settings where key = 'streak_reward';
  if cur > 0 and cur % coalesce((reward ->> 'every')::int, 7) = 0 then
    stars_reward := coalesce((reward ->> 'stars')::int, 10);
    insert into public.grants (user_id, source, stars, crowns, event_id)
    values (p_user, 'streak', stars_reward, 0, 'streak-' || p_user || '-' || p_day)
    on conflict (event_id) do nothing;
  end if;

  return jsonb_build_object('current', s.current, 'best', s.best, 'shields', s.shields, 'shieldsUsed', used, 'reward', stars_reward);
end $$;
revoke execute on function public.record_daily(uuid, date, int, int, int, int) from public, anon, authenticated;
grant execute on function public.record_daily(uuid, date, int, int, int, int) to service_role;

-- Buy a streak shield (the app takes the 10 stars from the wallet; the wallet moves to the
-- server in A2). At most 2 held.
create function public.buy_shield() returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.streaks (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.streaks set shields = shields + 1 where user_id = auth.uid() and shields < 2 returning shields into n;
  if n is null then raise exception 'You can hold up to 2 shields.'; end if;
  return n;
end $$;

-- Today's worldwide leaderboard: the top 100, plus your own place if you're lower down.
-- (Removed again in 20261129030000_daily_solved_share.sql: the app shows the share who solved it instead.)
-- Only players with a name (real accounts) are listed; offline results never count.
create function public.daily_leaderboard(p_day date)
returns table (place bigint, name text, correct int, total int, ms int, stars int, you boolean, players bigint)
language sql stable security definer set search_path = '' as $$
  with ranked as (
    select r.user_id, p.display_name, r.correct, r.total, r.ms, r.stars,
           row_number() over (order by r.correct desc, r.ms asc, r.submitted_at asc) as place,
           count(*) over () as players
    from public.daily_results r
    join public.profiles p on p.id = r.user_id
    where r.day = p_day and not r.offline and p.display_name is not null
  )
  select place, display_name, correct, total, ms, stars, user_id = auth.uid(), players
  from ranked
  where place <= 100 or user_id = auth.uid()
  order by place;
$$;
