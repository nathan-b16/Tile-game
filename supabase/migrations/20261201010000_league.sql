-- The weekly League (docs/league-backend-plan.md, docs/league-system.md).
--
--   * One global week in UTC, Sunday 00:00 → Saturday 23:59:59. Week 1 started 2026-01-04
--     (the same numbering as weekInfo() in src/leagueRules.ts). Every 4 weeks make a season.
--   * Ranks Bronze → Silver → Gold. Divisions of up to 30 players of one rank; a player joins
--     one on their first League Run of the week.
--   * 3 League Runs per UTC day, counted when a run starts. The best run of the week counts:
--     most rounds, then the lower total rebuild time, then whoever got there first.
--   * The server makes every board (Edge Function `league`, same code as the app) and checks every
--     answer. Players never write these tables; everything goes through the functions below.
--   * The weekly close moves the top players up and the bottom ones down, pays crowns 15/10/5
--     through `grants`, records trophies, titles and the Hall of Fame. Safe to run twice.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.league_weeks (
  id text primary key, -- 'W48'
  number int not null unique,
  season int not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'closing', 'closed')),
  closed_at timestamptz
);

create table public.divisions (
  id bigint generated always as identity primary key,
  week_id text not null references public.league_weeks (id) on delete cascade,
  rank text not null check (rank in ('Bronze', 'Silver', 'Gold')),
  number int not null,
  size int not null default 0,
  unique (week_id, rank, number)
);

create table public.division_members (
  division_id bigint not null references public.divisions (id) on delete cascade,
  week_id text not null references public.league_weeks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  best_rounds int not null default 0,
  best_ms int not null default 0,
  best_at timestamptz,
  final_place int,
  outcome text check (outcome in ('up', 'stay', 'down')),
  primary key (division_id, user_id),
  unique (week_id, user_id) -- one division per player per week
);
create index division_members_board on public.division_members (division_id, best_rounds desc, best_ms);
create index division_members_user on public.division_members (user_id);

create table public.league_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id text not null references public.league_weeks (id) on delete cascade,
  division_id bigint not null references public.divisions (id) on delete cascade,
  utc_day date not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'finished', 'abandoned', 'rejected')),
  rounds int not null default 0,
  total_ms int not null default 0,
  seed bigint not null, -- with LEAGUE_SECRET, makes every board of the run
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  finished_at timestamptz,
  client_version text,
  device_id text,
  flags text[] not null default '{}'
);
create index league_attempts_day on public.league_attempts (user_id, utc_day);
create index league_attempts_open on public.league_attempts (last_activity_at) where status = 'in_progress';

-- Every round of every run is kept, so a result can be checked again and rewards taken back.
create table public.league_attempt_rounds (
  attempt_id uuid not null references public.league_attempts (id) on delete cascade,
  round int not null,
  shown_at timestamptz not null default now(),
  memorize_ms int not null,
  submitted_at timestamptz,
  turns int[],
  correct boolean,
  client_ms int,
  rebuild_ms int,
  primary key (attempt_id, round)
);

-- What each player got when a week (or a season) closed. The app shows unseen rows as the
-- results ceremony. Unique per player, week and kind, so a close can never pay twice.
create table public.league_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id text not null references public.league_weeks (id) on delete cascade,
  kind text not null check (kind in ('week', 'season')),
  season int,
  division_id bigint references public.divisions (id) on delete set null,
  place int,
  size int,
  rank_before text, -- season rows: the best rank reached in the season
  rank_after text,
  outcome text,
  rounds int,
  ms int,
  crowns int not null default 0,
  trophy int check (trophy between 1 and 3),
  title text,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (user_id, week_id, kind)
);
create index league_results_unseen on public.league_results (user_id) where seen_at is null;

-- Division winners, week by week. The name is kept even if the account is deleted later.
create table public.hall_of_fame (
  week_id text not null references public.league_weeks (id) on delete cascade,
  division_id bigint not null references public.divisions (id) on delete cascade,
  rank text not null,
  user_id uuid references auth.users (id) on delete set null,
  name text not null,
  rounds int not null,
  ms int not null,
  primary key (week_id, division_id)
);

-- ---------------------------------------------------------------------------
-- Row Level Security and permissions. Standings are public; your runs and results are yours.
-- Nobody writes these tables directly: only the functions below (and the service role).
-- ---------------------------------------------------------------------------
alter table public.league_weeks enable row level security;
alter table public.divisions enable row level security;
alter table public.division_members enable row level security;
alter table public.league_attempts enable row level security;
alter table public.league_attempt_rounds enable row level security;
alter table public.league_results enable row level security;
alter table public.hall_of_fame enable row level security;

create policy "weeks are public" on public.league_weeks for select using (true);
create policy "divisions are public" on public.divisions for select using (true);
create policy "standings are public" on public.division_members for select using (true);
create policy "hall of fame is public" on public.hall_of_fame for select using (true);
create policy "own runs" on public.league_attempts for select using (user_id = auth.uid());
create policy "own results" on public.league_results for select using (user_id = auth.uid());
-- league_attempt_rounds: no player access (it holds the evidence used for checking).

grant select on public.league_weeks, public.divisions, public.division_members, public.hall_of_fame,
  public.league_attempts, public.league_results to authenticated;
revoke insert, update, delete on public.league_weeks, public.divisions, public.division_members,
  public.hall_of_fame, public.league_attempts, public.league_attempt_rounds, public.league_results
  from anon, authenticated;
grant all on public.league_weeks, public.divisions, public.division_members, public.hall_of_fame,
  public.league_attempts, public.league_attempt_rounds, public.league_results to service_role;

-- The board updates live while players in your division finish rounds.
alter publication supabase_realtime add table public.division_members;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Move a rank up (d = 1) or down (d = -1), staying within Bronze … Gold.
create function public.rank_step(r text, d int) returns text
language sql immutable set search_path = '' as $$
  select (array['Bronze', 'Silver', 'Gold'])[
    greatest(1, least(3, coalesce(array_position(array['Bronze', 'Silver', 'Gold'], r), 1) + d))]
$$;

create function public.rank_index(r text) returns int
language sql immutable set search_path = '' as $$
  select coalesce(array_position(array['Bronze', 'Silver', 'Gold'], r), 1)
$$;

-- The week that contains `ts`, created the first time it's needed.
create function public.league_week_at(ts timestamptz) returns public.league_weeks
language plpgsql security definer set search_path = '' as $$
declare
  v_epoch constant timestamptz := '2026-01-04 00:00:00+00';
  v_n int := floor(extract(epoch from (ts - v_epoch)) / 604800)::int + 1;
  v_week public.league_weeks;
begin
  insert into public.league_weeks (id, number, season, starts_at, ends_at)
  values ('W' || v_n, v_n, ceil(v_n / 4.0)::int, v_epoch + (v_n - 1) * interval '7 days', v_epoch + v_n * interval '7 days')
  on conflict (id) do nothing;
  select * into v_week from public.league_weeks where id = 'W' || v_n;
  return v_week;
end $$;

-- ---------------------------------------------------------------------------
-- League Runs. Called only by the Edge Function `league` (service role), which makes the
-- boards and checks the answers with the same code as the app.
-- ---------------------------------------------------------------------------

-- Start a run: Premium + a finished account + under 3 runs today. Joins a division on the first
-- run of the week. Returns the run id and today's count.
create function public.league_start(p_user uuid, p_seed bigint, p_version text default null, p_device text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_week public.league_weeks;
  v_rank text;
  v_today date := (now() at time zone 'utc')::date;
  v_used int;
  v_div bigint;
  v_attempt uuid;
begin
  if coalesce((select is_anonymous from auth.users where id = p_user), true) then
    raise exception 'Create a free account to play the League.';
  end if;
  if (select display_name from public.profiles where id = p_user) is null then
    raise exception 'Pick your name first.';
  end if;
  if coalesce((select banned from public.accounts_private where id = p_user), false) then
    raise exception 'This account can''t play the League.';
  end if;
  if not coalesce((select premium from public.entitlements where user_id = p_user), false) then
    raise exception 'The League is part of Premium.';
  end if;

  v_week := public.league_week_at(now());
  if v_week.status <> 'open' then raise exception 'The week is closing. Try again in a few minutes.'; end if;

  perform pg_advisory_xact_lock(hashtext('league-user:' || p_user::text));
  -- A run left open (app closed) ends now; it still counts as used.
  update public.league_attempts set status = 'abandoned', finished_at = now()
    where user_id = p_user and status = 'in_progress';
  select count(*) into v_used from public.league_attempts where user_id = p_user and utc_day = v_today;
  if v_used >= 3 then raise exception 'No League Runs left today. New runs at midnight UTC.'; end if;

  select division_id into v_div from public.division_members where week_id = v_week.id and user_id = p_user;
  if v_div is null then
    select case when rank in ('Bronze', 'Silver', 'Gold') then rank else 'Bronze' end into v_rank
      from public.profiles where id = p_user;
    perform pg_advisory_xact_lock(hashtext('league-division:' || v_week.id || ':' || v_rank));
    select id into v_div from public.divisions
      where week_id = v_week.id and rank = v_rank and size < 30 order by number limit 1;
    if v_div is null then
      insert into public.divisions (week_id, rank, number)
        values (v_week.id, v_rank, coalesce((select max(number) from public.divisions where week_id = v_week.id and rank = v_rank), 0) + 1)
        returning id into v_div;
    end if;
    insert into public.division_members (division_id, week_id, user_id) values (v_div, v_week.id, p_user);
    update public.divisions set size = size + 1 where id = v_div;
  end if;

  insert into public.league_attempts (user_id, week_id, division_id, utc_day, seed, client_version, device_id)
    values (p_user, v_week.id, v_div, v_today, p_seed, p_version, p_device)
    returning id into v_attempt;
  return jsonb_build_object('attempt', v_attempt, 'week', v_week.id, 'division', v_div, 'runsUsed', v_used + 1);
end $$;

-- Hand out round `p_round` of a run: records when it was shown. Returns the run's seed, which
-- the Edge Function turns into the board. Asking again for the same round keeps the first time.
create function public.league_round(p_user uuid, p_attempt uuid, p_round int, p_memorize_ms int)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_attempt public.league_attempts;
begin
  select * into v_attempt from public.league_attempts where id = p_attempt and user_id = p_user for update;
  if not found then raise exception 'Run not found.'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'This run has ended.'; end if;
  if p_round <> v_attempt.rounds + 1 then raise exception 'Wrong round.'; end if;
  if now() > (select ends_at from public.league_weeks where id = v_attempt.week_id) + interval '10 minutes' then
    raise exception 'The League week is over.';
  end if;
  insert into public.league_attempt_rounds (attempt_id, round, memorize_ms)
    values (p_attempt, p_round, p_memorize_ms)
    on conflict (attempt_id, round) do nothing;
  update public.league_attempts set last_activity_at = now() where id = p_attempt;
  return v_attempt.seed;
end $$;

-- Record a checked round. p_correct comes from the Edge Function, which checked the turns.
-- Time = the phone's rebuild time, but never less than the server's own clock allows (from
-- showing the board, minus the look time and up to 4 s for the tile animation and the network).
-- A rebuild faster than p_min_ms (0.3 s per tile that needed turning) is rejected as impossible.
create function public.league_submit(p_user uuid, p_attempt uuid, p_round int, p_turns int[], p_correct boolean, p_client_ms int, p_min_ms int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_attempt public.league_attempts;
  v_round public.league_attempt_rounds;
  v_server_ms int;
  v_rebuild int;
  v_ok boolean := p_correct;
  v_rejected boolean := false;
  v_best public.division_members;
begin
  select * into v_attempt from public.league_attempts where id = p_attempt and user_id = p_user for update;
  if not found then raise exception 'Run not found.'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'This run has ended.'; end if;
  if p_round <> v_attempt.rounds + 1 then raise exception 'Wrong round.'; end if;
  if now() > (select ends_at from public.league_weeks where id = v_attempt.week_id) + interval '10 minutes' then
    raise exception 'The League week is over.';
  end if;
  select * into v_round from public.league_attempt_rounds where attempt_id = p_attempt and round = p_round for update;
  if not found then raise exception 'That round was never shown.'; end if;
  if v_round.submitted_at is not null then raise exception 'That round was already checked.'; end if;

  v_server_ms := greatest(0, (extract(epoch from (now() - v_round.shown_at)) * 1000)::int - v_round.memorize_ms);
  v_rebuild := greatest(coalesce(p_client_ms, 0), v_server_ms - 4000, 0);
  if v_ok and v_rebuild < coalesce(p_min_ms, 0) then
    v_ok := false;
    v_rejected := true;
  end if;

  update public.league_attempt_rounds
    set submitted_at = now(), turns = p_turns, correct = v_ok, client_ms = p_client_ms, rebuild_ms = v_rebuild
    where attempt_id = p_attempt and round = p_round;

  if v_ok then
    update public.league_attempts
      set rounds = p_round, total_ms = total_ms + v_rebuild, last_activity_at = now()
      where id = p_attempt returning * into v_attempt;
    -- The best run of the week counts; it updates as soon as a round is cleared.
    update public.division_members
      set best_rounds = v_attempt.rounds, best_ms = v_attempt.total_ms, best_at = now()
      where division_id = v_attempt.division_id and user_id = p_user
        and (v_attempt.rounds > best_rounds or (v_attempt.rounds = best_rounds and v_attempt.total_ms < best_ms));
  else
    update public.league_attempts
      set status = case when v_rejected then 'rejected' else 'finished' end,
          flags = case when v_rejected then array_append(flags, 'too_fast') else flags end,
          finished_at = now(), last_activity_at = now()
      where id = p_attempt returning * into v_attempt;
  end if;

  select * into v_best from public.division_members where division_id = v_attempt.division_id and user_id = p_user;
  return jsonb_build_object(
    'correct', v_ok, 'rejected', v_rejected, 'rounds', v_attempt.rounds, 'totalMs', v_attempt.total_ms,
    'finished', not v_ok, 'best', jsonb_build_object('rounds', v_best.best_rounds, 'ms', v_best.best_ms));
end $$;

-- The app went to the background (or the player left): the run ends, rounds cleared still count.
create function public.league_abandon(p_user uuid, p_attempt uuid) returns void
language sql security definer set search_path = '' as $$
  update public.league_attempts set status = 'abandoned', finished_at = now()
  where id = p_attempt and user_id = p_user and status = 'in_progress';
$$;

-- Runs nobody touched for 10 minutes (app killed, phone off) end by themselves.
create function public.league_expire_stale() returns int
language sql security definer set search_path = '' as $$
  with done as (
    update public.league_attempts set status = 'abandoned', finished_at = now()
    where status = 'in_progress' and last_activity_at < now() - interval '10 minutes'
    returning 1
  )
  select count(*)::int from done;
$$;

-- ---------------------------------------------------------------------------
-- Closing a week. One transaction; a week that's already closed is left alone, and every reward
-- has a unique key, so running it twice never pays twice. p_force = close before the end (tests).
-- ---------------------------------------------------------------------------
create function public.league_close_week(p_week text, p_force boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_week public.league_weeks;
  v_div public.divisions;
  v_member record;
  v_size int;
  v_up int;
  v_down int;
  v_outcome text;
  v_new_rank text;
  v_crowns int;
  v_trophy int;
  v_title text;
  v_players int := 0;
begin
  select * into v_week from public.league_weeks where id = p_week for update;
  if not found then return 'no such week'; end if;
  if v_week.status = 'closed' then return 'already closed'; end if;
  if not p_force and now() < v_week.ends_at + interval '10 minutes' then return 'not over yet'; end if;

  update public.league_weeks set status = 'closing' where id = p_week;
  update public.league_attempts set status = 'abandoned', finished_at = now()
    where week_id = p_week and status = 'in_progress';

  for v_div in select * from public.divisions where week_id = p_week order by rank, number loop
    select count(*) into v_size from public.division_members where division_id = v_div.id;
    -- 30 players: 5 up and 5 down. Smaller divisions: about one in six, at least one up.
    v_up := least(5, greatest(1, round(v_size / 6.0)::int));
    v_down := least(5, floor(v_size / 6.0)::int);

    for v_member in
      select dm.*, row_number() over (order by dm.best_rounds desc, dm.best_ms asc, dm.best_at asc nulls last, dm.joined_at asc) as place
      from public.division_members dm where dm.division_id = v_div.id
      order by place
    loop
      v_outcome := case
        when v_member.place <= v_up and v_member.best_rounds > 0 and v_div.rank <> 'Gold' then 'up'
        when v_member.place > v_size - v_down and v_div.rank <> 'Bronze' then 'down'
        else 'stay' end;
      v_new_rank := public.rank_step(v_div.rank, case v_outcome when 'up' then 1 when 'down' then -1 else 0 end);
      v_crowns := case when v_member.best_rounds > 0 and v_member.place <= 3 then (array[15, 10, 5])[v_member.place::int] else 0 end;
      v_trophy := case when v_member.best_rounds > 0 and v_member.place <= 3 then v_member.place::int end;
      v_title := case when v_member.best_rounds > 0 and v_member.place = 1 then 'Week ' || v_week.number || ' Champion' end;

      update public.division_members set final_place = v_member.place, outcome = v_outcome
        where division_id = v_div.id and user_id = v_member.user_id;
      update public.profiles set rank = v_new_rank where id = v_member.user_id;

      if v_crowns > 0 then
        insert into public.grants (user_id, source, crowns, event_id)
          values (v_member.user_id, 'league_week', v_crowns, 'league:' || p_week || ':' || v_member.user_id)
          on conflict (event_id) do nothing;
      end if;

      insert into public.league_results (user_id, week_id, kind, season, division_id, place, size, rank_before, rank_after,
                                         outcome, rounds, ms, crowns, trophy, title)
        values (v_member.user_id, p_week, 'week', v_week.season, v_div.id, v_member.place, v_size, v_div.rank, v_new_rank,
                v_outcome, v_member.best_rounds, v_member.best_ms, v_crowns, v_trophy, v_title)
        on conflict (user_id, week_id, kind) do nothing;

      if v_member.place = 1 and v_member.best_rounds > 0 then
        insert into public.hall_of_fame (week_id, division_id, rank, user_id, name, rounds, ms)
          values (p_week, v_div.id, v_div.rank, v_member.user_id,
                  coalesce((select display_name from public.profiles where id = v_member.user_id), 'Player'),
                  v_member.best_rounds, v_member.best_ms)
          on conflict (week_id, division_id) do nothing;
      end if;
      v_players := v_players + 1;
    end loop;
  end loop;

  -- The last week of a season: a monthly trophy in the best rank each player reached, then
  -- everyone moves down one rank for the new season.
  if v_week.number % 4 = 0 then
    insert into public.league_results (user_id, week_id, kind, season, rank_before)
      select r.user_id, p_week, 'season', v_week.season,
             (array['Bronze', 'Silver', 'Gold'])[max(greatest(public.rank_index(r.rank_before), public.rank_index(r.rank_after)))]
      from public.league_results r
      join public.league_weeks lw on lw.id = r.week_id
      where r.kind = 'week' and lw.season = v_week.season
      group by r.user_id
      on conflict (user_id, week_id, kind) do nothing;
    update public.profiles set rank = public.rank_step(rank, -1) where rank in ('Silver', 'Gold');
    update public.league_results r set rank_after = p.rank
      from public.profiles p
      where p.id = r.user_id and r.week_id = p_week and r.kind = 'season';
  end if;

  update public.league_weeks set status = 'closed', closed_at = now() where id = p_week;
  return 'closed ' || p_week || ': ' || v_players || ' players';
end $$;

-- Close every week that has ended (with 10 minutes for runs still finishing), and make sure the
-- current week exists. Runs every hour, so a missed run catches up by itself.
create function public.league_close_due() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_id text;
  v_count int := 0;
begin
  perform public.league_week_at(now());
  for v_id in
    select id from public.league_weeks
    where status <> 'closed' and ends_at + interval '10 minutes' <= now()
    order by number
  loop
    perform public.league_close_week(v_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- For the app (any signed-in player, guests included: they can watch).
-- ---------------------------------------------------------------------------

-- The League tab: the week, your rank, your division's standings (or, before your first run,
-- the division you'd join), runs used today, your best, and last week's top 3.
create function public.league_board() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_week public.league_weeks;
  v_rank text;
  v_div public.divisions;
  v_joined boolean;
  v_prev_week text;
  v_prev_div bigint;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  v_week := public.league_week_at(now());
  select case when rank in ('Bronze', 'Silver', 'Gold') then rank else 'Bronze' end into v_rank
    from public.profiles where id = v_uid;
  v_rank := coalesce(v_rank, 'Bronze');

  select d.* into v_div from public.division_members dm join public.divisions d on d.id = dm.division_id
    where dm.week_id = v_week.id and dm.user_id = v_uid;
  v_joined := found;
  if not v_joined then
    select * into v_div from public.divisions
      where week_id = v_week.id and rank = v_rank order by (size >= 30), number limit 1;
  end if;

  -- Last week's top 3: the division you were in, or the first division of your rank.
  v_prev_week := 'W' || (v_week.number - 1);
  select division_id into v_prev_div from public.division_members where week_id = v_prev_week and user_id = v_uid;
  if v_prev_div is null then
    select id into v_prev_div from public.divisions where week_id = v_prev_week and rank = v_rank order by number limit 1;
  end if;

  return jsonb_build_object(
    'week', jsonb_build_object('id', v_week.id, 'number', v_week.number, 'season', v_week.season,
                               'startsAt', v_week.starts_at, 'endsAt', v_week.ends_at, 'status', v_week.status),
    'rank', v_rank,
    'joined', v_joined,
    'division', case when v_div.id is null then null
                     else jsonb_build_object('id', v_div.id, 'number', v_div.number, 'rank', v_div.rank, 'size', v_div.size) end,
    'runsUsed', (select count(*) from public.league_attempts
                 where user_id = v_uid and utc_day = (now() at time zone 'utc')::date),
    'members', coalesce((
      select jsonb_agg(to_jsonb(x) - 'best_at' - 'joined_at'
                       order by x.rounds desc, x.ms asc, x.best_at asc nulls last, x.joined_at asc)
      from (
        select coalesce(p.display_name, 'Player') as name, p.title, p.banner,
               dm.best_rounds as rounds, dm.best_ms as ms, dm.best_at, dm.joined_at,
               dm.user_id = v_uid as you,
               (select count(*) from public.division_members w2 where w2.user_id = dm.user_id) as weeks,
               coalesce((select jsonb_agg(jsonb_build_object('place', r.trophy, 'week', lw.number) order by lw.number)
                         from public.league_results r join public.league_weeks lw on lw.id = r.week_id
                         where r.user_id = dm.user_id and r.trophy is not null), '[]'::jsonb) as trophies
        from public.division_members dm
        left join public.profiles p on p.id = dm.user_id
        where dm.division_id = v_div.id
      ) x), '[]'::jsonb),
    'podium', coalesce((
      select jsonb_agg(jsonb_build_object('name', coalesce(p.display_name, 'Player'), 'place', dm.final_place,
                                          'rounds', dm.best_rounds, 'ms', dm.best_ms, 'title', p.title,
                                          'banner', coalesce(p.banner, 'none'), 'you', dm.user_id = v_uid)
                       order by dm.final_place)
      from public.division_members dm left join public.profiles p on p.id = dm.user_id
      where dm.division_id = v_prev_div and dm.final_place <= 3 and dm.best_rounds > 0), '[]'::jsonb)
  );
end $$;

-- Hall of Fame: the Gold division winners, newest first.
create function public.league_hall_of_fame(p_limit int default 20) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.week desc, t.division), '[]'::jsonb)
  from (
    select lw.number as week, d.number as division, h.name, h.rounds, h.ms, h.user_id = auth.uid() as you
    from public.hall_of_fame h
    join public.league_weeks lw on lw.id = h.week_id
    join public.divisions d on d.id = h.division_id
    where h.rank = 'Gold'
    order by lw.number desc, d.number
    limit least(greatest(p_limit, 1), 100)
  ) t;
$$;

-- Results not shown yet (weekly and season), each with the division's top 3 that week.
create function public.league_my_results() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'week', lw.number, 'season', r.season, 'place', r.place, 'size', r.size,
      'rankBefore', r.rank_before, 'rankAfter', r.rank_after, 'outcome', r.outcome,
      'rounds', r.rounds, 'ms', r.ms, 'crowns', r.crowns, 'trophy', r.trophy, 'title', r.title,
      'top3', coalesce((
        select jsonb_agg(jsonb_build_object('name', coalesce(p.display_name, 'Player'), 'you', dm.user_id = auth.uid())
                         order by dm.final_place)
        from public.division_members dm left join public.profiles p on p.id = dm.user_id
        where dm.division_id = r.division_id and dm.final_place <= 3), '[]'::jsonb)
    ) order by lw.number, r.kind desc), '[]'::jsonb)
  from public.league_results r
  join public.league_weeks lw on lw.id = r.week_id
  where r.user_id = auth.uid() and r.seen_at is null;
$$;

create function public.league_results_seen(p_ids bigint[]) returns void
language sql security definer set search_path = '' as $$
  update public.league_results set seen_at = now()
  where user_id = auth.uid() and id = any (p_ids) and seen_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public.league_week_at(timestamptz), public.league_start(uuid, bigint, text, text),
  public.league_round(uuid, uuid, int, int), public.league_submit(uuid, uuid, int, int[], boolean, int, int),
  public.league_abandon(uuid, uuid), public.league_expire_stale(), public.league_close_week(text, boolean),
  public.league_close_due()
  from public, anon, authenticated;
grant execute on function public.league_week_at(timestamptz), public.league_start(uuid, bigint, text, text),
  public.league_round(uuid, uuid, int, int), public.league_submit(uuid, uuid, int, int[], boolean, int, int),
  public.league_abandon(uuid, uuid), public.league_expire_stale(), public.league_close_week(text, boolean),
  public.league_close_due()
  to service_role;

revoke execute on function public.league_board(), public.league_hall_of_fame(int), public.league_my_results(),
  public.league_results_seen(bigint[]) from public, anon;
grant execute on function public.league_board(), public.league_hall_of_fame(int), public.league_my_results(),
  public.league_results_seen(bigint[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Schedules (pg_cron is already on for the yearly gifts)
-- ---------------------------------------------------------------------------
select cron.schedule('league-close-weeks', '15 * * * *', $$select public.league_close_due()$$);
select cron.schedule('league-expire-runs', '*/5 * * * *', $$select public.league_expire_stale()$$);
