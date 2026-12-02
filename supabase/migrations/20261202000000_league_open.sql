-- The League without Premium, for the closed test (decided 2026-12-02): every signed-in player
-- with a name can play their 3 runs a day. At launch, turn Premium back on with one line:
--
--   update public.app_settings set league_needs_premium = true;
--
-- and set LEAGUE_NEEDS_PREMIUM = true in src/levels.ts (the app's side), then send an update.

create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1), -- a single row
  league_needs_premium boolean not null default false
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;
-- Only the database's own functions read it; players never see or change it.
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

-- Same as in 20261201010000_league.sql, except the Premium check follows app_settings.
create or replace function public.league_start(p_user uuid, p_seed bigint, p_version text default null, p_device text default null)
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
  if coalesce((select league_needs_premium from public.app_settings where id = 1), true)
     and not coalesce((select premium from public.entitlements where user_id = p_user), false) then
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
