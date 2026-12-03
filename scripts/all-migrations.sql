-- ===== supabase/migrations/20261126000000_accounts.sql =====
-- Accounts, profile, entitlements and purchases (docs/accounts-and-payments-plan.md).
--
-- Rules:
--   * Every auth user (guest or real) gets rows in profiles, accounts_private, entitlements.
--   * Players can READ their own private rows. They never write entitlements, purchases or
--     grants: those come only from the purchase webhook (service role) through
--     apply_purchase_event().
--   * Profile changes go through functions that check the rules (name, age).

-- ---------------------------------------------------------------------------
-- Public profile: what other players can see.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  name_changed_at timestamptz,
  rank text not null default 'Pine',
  title text,
  banner text not null default 'none',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Private account data: only the player (and the server) can read it.
-- ---------------------------------------------------------------------------
create table public.accounts_private (
  id uuid primary key references auth.users (id) on delete cascade,
  birth_year int check (birth_year between 1900 and 2100),
  country text,
  terms_version text,
  terms_accepted_at timestamptz,
  marketing_email boolean not null default false,
  banned boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Entitlements: the single answer to "what does this player have?".
-- Written only by apply_purchase_event() (RevenueCat webhook / test purchases).
-- ---------------------------------------------------------------------------
create table public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  premium_lifetime boolean not null default false,
  plus_active boolean not null default false,
  plus_expires_at timestamptz,
  plus_will_renew boolean not null default false,
  plus_in_grace boolean not null default false,
  -- app_store / play_store / stripe (web) / test: where the player manages the subscription
  plus_store text,
  premium boolean generated always as (premium_lifetime or plus_active) stored,
  last_event_id text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Purchase history and the raw webhook events (idempotency: one row per event id).
-- ---------------------------------------------------------------------------
create table public.purchase_events (
  id text primary key, -- RevenueCat event id
  user_id uuid references auth.users (id) on delete set null,
  type text not null,
  product_id text,
  store text,
  price numeric,
  currency text,
  happened_at timestamptz not null default now(),
  payload jsonb not null
);
create index purchase_events_user on public.purchase_events (user_id, happened_at desc);

-- ---------------------------------------------------------------------------
-- Grants: stars/crowns the server gives (monthly Plus gift; later League rewards).
-- The app claims them into the wallet with claim_grants(). Unique per event, so a
-- renewal can't pay twice.
-- ---------------------------------------------------------------------------
create table public.grants (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null, -- 'plus_monthly', later 'league_week', ...
  stars int not null default 0,
  crowns int not null default 0,
  event_id text unique,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  revoked_at timestamptz
);
create index grants_unclaimed on public.grants (user_id) where claimed_at is null and revoked_at is null;

-- ---------------------------------------------------------------------------
-- Cloud save: the app's whole local save (progress, wallet, items, meta) as JSON.
-- The app merges local and cloud ("keep the higher value") before writing.
-- ---------------------------------------------------------------------------
create table public.game_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Devices: push tokens later; multi-account checks for the League.
-- ---------------------------------------------------------------------------
create table public.devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text not null,
  platform text,
  push_token text,
  last_seen timestamptz not null default now(),
  primary key (user_id, device_id)
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts_private enable row level security;
alter table public.entitlements enable row level security;
alter table public.purchase_events enable row level security;
alter table public.grants enable row level security;
alter table public.game_saves enable row level security;
alter table public.devices enable row level security;

create policy "profiles are public" on public.profiles for select using (true);
create policy "own private data" on public.accounts_private for select using (id = auth.uid());
create policy "own entitlements" on public.entitlements for select using (user_id = auth.uid());
create policy "own purchases" on public.purchase_events for select using (user_id = auth.uid());
create policy "own grants" on public.grants for select using (user_id = auth.uid());
create policy "own save: read" on public.game_saves for select using (user_id = auth.uid());
create policy "own save: insert" on public.game_saves for insert with check (user_id = auth.uid());
create policy "own save: update" on public.game_saves for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own devices" on public.devices for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Players never write these directly (no insert/update/delete policies):
-- profiles, accounts_private, entitlements, purchase_events, grants.
revoke insert, update, delete on public.profiles, public.accounts_private, public.entitlements,
  public.purchase_events, public.grants from anon, authenticated;

-- The app listens to its own entitlements row and grants (Premium unlocks live).
alter publication supabase_realtime add table public.entitlements, public.grants;

-- ---------------------------------------------------------------------------
-- New user → empty rows.
-- ---------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.accounts_private (id) values (new.id);
  insert into public.entitlements (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Names
-- ---------------------------------------------------------------------------
create function public.name_problem(n text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  squashed text := lower(replace(coalesce(n, ''), ' ', ''));
  bad text;
begin
  if length(trim(coalesce(n, ''))) < 3 then return 'At least 3 characters.'; end if;
  if length(trim(n)) > 16 then return 'At most 16 characters.'; end if;
  if trim(n) !~ '^[A-Za-z0-9 ]+$' then return 'Letters, numbers and spaces only.'; end if;
  foreach bad in array array['admin','twirly','official','moderator','support','fuck','shit','bitch','cunt','nazi','sex'] loop
    if position(bad in squashed) > 0 then return 'Please choose a different name.'; end if;
  end loop;
  return null;
end $$;

-- A wooden name for players under 13 (they don't choose their own).
create function public.generated_name() returns text
language sql volatile set search_path = '' as $$
  select (array['Maple','Oak','Birch','Cedar','Walnut','Pine','Cherry','Aspen','Elm','Willow'])[1 + floor(random() * 10)::int]
      || (array['Fox','Owl','Wren','Acorn','Spin','Finch','Sprout','Moss','Badger','Robin'])[1 + floor(random() * 10)::int]
      || (10 + floor(random() * 90)::int)::text
$$;

-- Called once when a guest creates a real account: name + birth year.
-- Under 13: the name is generated by the server, whatever the app sends.
create function public.complete_profile(p_name text, p_birth_year int) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  final_name text := trim(p_name);
  result public.profiles;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if p_birth_year is null or p_birth_year < 1900 or p_birth_year > extract(year from now()) then
    raise exception 'Invalid birth year';
  end if;
  if extract(year from now()) - p_birth_year < 13 then
    final_name := public.generated_name();
  elsif public.name_problem(final_name) is not null then
    raise exception '%', public.name_problem(final_name);
  end if;
  update public.accounts_private set birth_year = p_birth_year where id = uid;
  update public.profiles set display_name = final_name where id = uid returning * into result;
  return result;
end $$;

-- One free rename every 30 days (the first name is free). Under-13s can't rename.
create function public.set_display_name(p_name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  born int;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select * into p from public.profiles where id = uid;
  select birth_year into born from public.accounts_private where id = uid;
  if born is not null and extract(year from now()) - born < 13 then raise exception 'Names are chosen for players under 13.'; end if;
  if public.name_problem(p_name) is not null then raise exception '%', public.name_problem(p_name); end if;
  if p.name_changed_at is not null and p.name_changed_at > now() - interval '30 days' then
    raise exception 'You can change your name once every 30 days.';
  end if;
  update public.profiles set display_name = trim(p_name), name_changed_at = now() where id = uid returning * into p;
  return p;
end $$;

-- Cosmetic choices shown next to the name (title, banner).
create function public.set_look(p_title text, p_banner text) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set title = p_title, banner = coalesce(p_banner, 'none') where id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Grants: the app moves unclaimed stars/crowns into its wallet.
-- ---------------------------------------------------------------------------
create function public.claim_grants() returns setof public.grants
language sql security definer set search_path = '' as $$
  update public.grants set claimed_at = now()
  where user_id = auth.uid() and claimed_at is null and revoked_at is null
  returning *;
$$;

-- ---------------------------------------------------------------------------
-- Delete my account (required by Apple and Google). Cascades to every table.
-- ---------------------------------------------------------------------------
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Purchases: one RevenueCat-style event → entitlements, history, monthly gift.
-- Only the service role (the webhook function) may call this.
-- Products: premium_lifetime (one-time), plus_monthly (subscription).
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key,
  value jsonb not null
);
alter table public.settings enable row level security;
create policy "settings are public" on public.settings for select using (true);
insert into public.settings (key, value) values
  ('plus_monthly_gift', '{"stars": 150, "crowns": 0}');

create function public.apply_purchase_event(e jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ev_id text := e ->> 'id';
  ev_type text := e ->> 'type';
  product text := e ->> 'product_id';
  uid uuid;
  is_plus boolean;
  expires timestamptz;
  refund boolean := coalesce(e ->> 'cancel_reason', '') = 'CUSTOMER_SUPPORT';
  gift jsonb;
begin
  if ev_id is null or ev_type is null then raise exception 'Event needs id and type'; end if;

  -- RevenueCat app_user_id is our account id. Anonymous RevenueCat ids ($RCAnonymousID…) are ignored.
  begin
    uid := (e ->> 'app_user_id')::uuid;
  exception when others then
    uid := null;
  end;

  -- Already handled? (webhooks can arrive more than once)
  insert into public.purchase_events (id, user_id, type, product_id, store, price, currency, happened_at, payload)
  values (
    ev_id, uid, ev_type, product, e ->> 'store',
    nullif(e ->> 'price', '')::numeric, e ->> 'currency',
    coalesce(to_timestamp((e ->> 'event_timestamp_ms')::bigint / 1000.0), now()), e
  )
  on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  if uid is null or not exists (select 1 from auth.users where id = uid) then return 'unknown user'; end if;

  is_plus := product like 'plus%';
  expires := case when e ? 'expiration_at_ms' and e ->> 'expiration_at_ms' is not null
                  then to_timestamp((e ->> 'expiration_at_ms')::bigint / 1000.0) end;

  if not is_plus then
    -- One-time Premium
    if ev_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE') then
      update public.entitlements set premium_lifetime = true, last_event_id = ev_id, updated_at = now() where user_id = uid;
    elsif ev_type = 'CANCELLATION' and refund then
      update public.entitlements set premium_lifetime = false, last_event_id = ev_id, updated_at = now() where user_id = uid;
    end if;
    return 'ok';
  end if;

  -- Premium Plus subscription
  if ev_type in ('INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE') then
    update public.entitlements
      set plus_active = true, plus_expires_at = expires, plus_will_renew = true, plus_in_grace = false,
          plus_store = coalesce(lower(e ->> 'store'), plus_store), last_event_id = ev_id, updated_at = now()
      where user_id = uid;
    -- Monthly gift on every paid period (first purchase and each renewal), once per event.
    if ev_type in ('INITIAL_PURCHASE', 'RENEWAL') then
      select value into gift from public.settings where key = 'plus_monthly_gift';
      insert into public.grants (user_id, source, stars, crowns, event_id)
      values (uid, 'plus_monthly', coalesce((gift ->> 'stars')::int, 0), coalesce((gift ->> 'crowns')::int, 0), ev_id)
      on conflict (event_id) do nothing;
    end if;
  elsif ev_type = 'CANCELLATION' then
    if refund then
      update public.entitlements set plus_active = false, plus_will_renew = false, plus_in_grace = false,
        last_event_id = ev_id, updated_at = now() where user_id = uid;
      -- Take back gifts not yet moved into the wallet.
      update public.grants set revoked_at = now()
        where user_id = uid and source = 'plus_monthly' and claimed_at is null and revoked_at is null;
    else
      -- Cancelled: stays active until the end of the paid period.
      update public.entitlements set plus_will_renew = false, last_event_id = ev_id, updated_at = now() where user_id = uid;
    end if;
  elsif ev_type = 'BILLING_ISSUE' then
    update public.entitlements set plus_in_grace = true, last_event_id = ev_id, updated_at = now() where user_id = uid;
  elsif ev_type = 'EXPIRATION' then
    update public.entitlements set plus_active = false, plus_will_renew = false, plus_in_grace = false,
      last_event_id = ev_id, updated_at = now() where user_id = uid;
  end if;
  return 'ok';
end $$;

revoke execute on function public.apply_purchase_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_purchase_event(jsonb) to service_role;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ===== supabase/migrations/20261129000000_plus_gift_crowns.sql =====
-- Premium Plus monthly gift: 150 stars and 5 crowns (decided 2026-11-29).
update public.settings set value = '{"stars": 150, "crowns": 5}' where key = 'plus_monthly_gift';

-- ===== supabase/migrations/20261129010000_plus_yearly.sql =====
-- Premium Plus yearly ($59.99/year, decided 2026-11-29).
-- A yearly subscriber still gets the monthly gift every month: the first one with the purchase
-- (and each yearly renewal), the other eleven from a daily scheduled job.

-- Which Plus product the player has (plus_monthly / plus_yearly), for the gift job and "Your plan".
alter table public.entitlements add column plus_product text;

create or replace function public.apply_purchase_event(e jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ev_id text := e ->> 'id';
  ev_type text := e ->> 'type';
  product text := e ->> 'product_id';
  uid uuid;
  is_plus boolean;
  expires timestamptz;
  refund boolean := coalesce(e ->> 'cancel_reason', '') = 'CUSTOMER_SUPPORT';
  gift jsonb;
begin
  if ev_id is null or ev_type is null then raise exception 'Event needs id and type'; end if;

  -- RevenueCat app_user_id is our account id. Anonymous RevenueCat ids ($RCAnonymousID…) are ignored.
  begin
    uid := (e ->> 'app_user_id')::uuid;
  exception when others then
    uid := null;
  end;

  -- Already handled? (webhooks can arrive more than once)
  insert into public.purchase_events (id, user_id, type, product_id, store, price, currency, happened_at, payload)
  values (
    ev_id, uid, ev_type, product, e ->> 'store',
    nullif(e ->> 'price', '')::numeric, e ->> 'currency',
    coalesce(to_timestamp((e ->> 'event_timestamp_ms')::bigint / 1000.0), now()), e
  )
  on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  if uid is null or not exists (select 1 from auth.users where id = uid) then return 'unknown user'; end if;

  is_plus := product like 'plus%';
  expires := case when e ? 'expiration_at_ms' and e ->> 'expiration_at_ms' is not null
                  then to_timestamp((e ->> 'expiration_at_ms')::bigint / 1000.0) end;

  if not is_plus then
    -- One-time Premium
    if ev_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE') then
      update public.entitlements set premium_lifetime = true, last_event_id = ev_id, updated_at = now() where user_id = uid;
    elsif ev_type = 'CANCELLATION' and refund then
      update public.entitlements set premium_lifetime = false, last_event_id = ev_id, updated_at = now() where user_id = uid;
    end if;
    return 'ok';
  end if;

  -- Premium Plus subscription (monthly or yearly)
  if ev_type in ('INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE') then
    update public.entitlements
      set plus_active = true, plus_expires_at = expires, plus_will_renew = true, plus_in_grace = false,
          plus_store = coalesce(lower(e ->> 'store'), plus_store), plus_product = product,
          last_event_id = ev_id, updated_at = now()
      where user_id = uid;
    -- Gift with every payment (first purchase and each renewal), once per event.
    if ev_type in ('INITIAL_PURCHASE', 'RENEWAL') then
      select value into gift from public.settings where key = 'plus_monthly_gift';
      insert into public.grants (user_id, source, stars, crowns, event_id)
      values (uid, 'plus_monthly', coalesce((gift ->> 'stars')::int, 0), coalesce((gift ->> 'crowns')::int, 0), ev_id)
      on conflict (event_id) do nothing;
    end if;
  elsif ev_type = 'CANCELLATION' then
    if refund then
      update public.entitlements set plus_active = false, plus_will_renew = false, plus_in_grace = false,
        last_event_id = ev_id, updated_at = now() where user_id = uid;
      -- Take back gifts not yet moved into the wallet.
      update public.grants set revoked_at = now()
        where user_id = uid and source = 'plus_monthly' and claimed_at is null and revoked_at is null;
    else
      -- Cancelled: stays active until the end of the paid period.
      update public.entitlements set plus_will_renew = false, last_event_id = ev_id, updated_at = now() where user_id = uid;
    end if;
  elsif ev_type = 'BILLING_ISSUE' then
    update public.entitlements set plus_in_grace = true, last_event_id = ev_id, updated_at = now() where user_id = uid;
  elsif ev_type = 'EXPIRATION' then
    update public.entitlements set plus_active = false, plus_will_renew = false, plus_in_grace = false,
      last_event_id = ev_id, updated_at = now() where user_id = uid;
  end if;
  return 'ok';
end $$;

revoke execute on function public.apply_purchase_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_purchase_event(jsonb) to service_role;

-- Monthly gifts for yearly subscribers: anyone on plus_yearly whose last gift is 30+ days old gets
-- the next one. Safe to run any number of times a day (one gift per player per 30 days).
create function public.grant_yearly_gifts() returns int
language plpgsql security definer set search_path = '' as $$
declare
  gift jsonb;
  n int;
begin
  select value into gift from public.settings where key = 'plus_monthly_gift';
  insert into public.grants (user_id, source, stars, crowns, event_id)
  select en.user_id, 'plus_monthly', coalesce((gift ->> 'stars')::int, 0), coalesce((gift ->> 'crowns')::int, 0),
         'yearly-' || en.user_id || '-' || to_char(now(), 'YYYY-MM-DD')
  from public.entitlements en
  where en.plus_active and en.plus_product = 'plus_yearly'
    and not exists (
      select 1 from public.grants g
      where g.user_id = en.user_id and g.source = 'plus_monthly' and g.created_at > now() - interval '30 days'
    )
  on conflict (event_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.grant_yearly_gifts() from public, anon, authenticated;

-- Run it every day at 03:00 UTC.
create extension if not exists pg_cron;
select cron.schedule('yearly-plus-gifts', '0 3 * * *', $$select public.grant_yearly_gifts()$$);

-- ===== supabase/migrations/20261129020000_daily.sql =====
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

-- ===== supabase/migrations/20261129030000_daily_solved_share.sql =====
-- Daily puzzle: no worldwide leaderboard (decided 2026-11-29). At the end of the puzzle the
-- player sees what share of today's players solved it (all tiles right).
drop function if exists public.daily_leaderboard(date);

create function public.daily_solved_share(p_day date)
returns table (players bigint, solved bigint)
language sql stable security definer set search_path = '' as $$
  select count(*), count(*) filter (where correct = total)
  from public.daily_results
  where day = p_day and not offline;
$$;
revoke execute on function public.daily_solved_share(date) from public, anon;
grant execute on function public.daily_solved_share(date) to authenticated, service_role;

-- ===== supabase/migrations/20261130000000_guest_merge.sql =====
-- Signing in to an EXISTING account from a guest (docs/sign-in-flow.md).
--
-- A new email simply upgrades the guest in place (same id, nothing to move). But when the email
-- already has an account, the app switches to that account and the guest's server data would be
-- left behind. So:
--   1. While still the guest, the app calls start_guest_merge() and keeps the one-time token.
--   2. After the code, now signed in to the account, it calls finish_guest_merge(token).
--   3. The server moves the guest's purchases, entitlements, Daily results, streak, gifts and save
--      to the account, then deletes the empty guest.
-- Only the guest itself can create the token, so nobody can pull someone else's guest data in.

create table public.guest_merges (
  token uuid primary key default gen_random_uuid(),
  guest_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.guest_merges enable row level security;
-- No policies: only the functions below touch it.

create function public.start_guest_merge() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not coalesce((select is_anonymous from auth.users where id = uid), false) then
    return null; -- not a guest: nothing to carry over
  end if;
  delete from public.guest_merges where guest_id = uid;
  insert into public.guest_merges (guest_id) values (uid) returning token into t;
  return t;
end $$;

create function public.finish_guest_merge(p_token uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g uuid;
  ge public.entitlements;
  gs public.streaks;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  delete from public.guest_merges
    where token = p_token and created_at > now() - interval '1 day'
    returning guest_id into g;
  if g is null or g = uid then return false; end if;
  -- Only a guest that's still a guest (never one that became a real account).
  if not coalesce((select is_anonymous from auth.users where id = g), false) then return false; end if;

  -- Premium / Plus: keep what the account has, add what the guest bought.
  select * into ge from public.entitlements where user_id = g;
  if found then
    update public.entitlements e set
      premium_lifetime = e.premium_lifetime or ge.premium_lifetime,
      plus_active      = e.plus_active or ge.plus_active,
      plus_expires_at  = greatest(e.plus_expires_at, ge.plus_expires_at),
      plus_will_renew  = e.plus_will_renew or ge.plus_will_renew,
      plus_in_grace    = case when e.plus_active then e.plus_in_grace else ge.plus_in_grace end,
      plus_store       = coalesce(case when e.plus_active then e.plus_store end, ge.plus_store, e.plus_store),
      plus_product     = coalesce(case when e.plus_active then e.plus_product end, ge.plus_product, e.plus_product),
      updated_at       = now()
    where e.user_id = uid;
  end if;

  -- Purchase history and unclaimed gifts.
  update public.purchase_events set user_id = uid where user_id = g;
  update public.grants set user_id = uid where user_id = g;

  -- Daily puzzle: the guest's days where the account has none.
  insert into public.daily_results (user_id, day, correct, total, ms, stars, offline, submitted_at)
    select uid, day, correct, total, ms, stars, offline, submitted_at from public.daily_results where user_id = g
    on conflict (user_id, day) do nothing;
  insert into public.daily_starts (user_id, day, started_at)
    select uid, day, started_at from public.daily_starts where user_id = g
    on conflict (user_id, day) do nothing;

  -- Streak: the better current run, the higher best, shields added up (max 2).
  select * into gs from public.streaks where user_id = g;
  if found then
    insert into public.streaks (user_id, current, best, last_day, shields)
      values (uid, gs.current, gs.best, gs.last_day, gs.shields)
    on conflict (user_id) do update set
      current  = case when excluded.last_day > coalesce(public.streaks.last_day, '-infinity'::date)
                        or (excluded.last_day = public.streaks.last_day and excluded.current > public.streaks.current)
                      then excluded.current else public.streaks.current end,
      last_day = greatest(public.streaks.last_day, excluded.last_day),
      best     = greatest(public.streaks.best, excluded.best),
      shields  = least(2, public.streaks.shields + excluded.shields);
  end if;

  -- Cloud save: if the account has none, take the guest's. (If it has one, the app merges the
  -- guest's save from the phone into it right after signing in.)
  insert into public.game_saves (user_id, data, updated_at)
    select uid, data, updated_at from public.game_saves where user_id = g
    on conflict (user_id) do nothing;

  -- The guest is empty now.
  delete from auth.users where id = g;
  return true;
end $$;

revoke execute on function public.start_guest_merge() from public, anon;
revoke execute on function public.finish_guest_merge(uuid) from public, anon;
grant execute on function public.start_guest_merge() to authenticated;
grant execute on function public.finish_guest_merge(uuid) to authenticated;

-- ===== supabase/migrations/20261130010000_table_grants.sql =====
-- Table permissions for the app (docs/sign-in-flow.md).
--
-- Newer Supabase cloud projects no longer give the API roles access to new tables automatically,
-- so the app got "permission denied for table profiles / entitlements / streaks / game_saves..."
-- and could never load the signed-in account: it looked like a guest forever. (The local
-- Supabase still grants them by default, which is why it worked there.)
--
-- Row Level Security still decides WHICH rows each player sees (only their own, except public
-- profiles and settings). These grants only allow the kind of access the policies were written
-- for. Everything players must not write (entitlements, purchases, grants, streaks, Daily results)
-- stays read-only: those change only through the server functions.

grant usage on schema public to anon, authenticated, service_role;

-- Read: your own rows (RLS), public profiles and settings.
grant select on public.profiles, public.accounts_private, public.entitlements, public.purchase_events,
  public.grants, public.game_saves, public.devices, public.settings,
  public.daily_results, public.streaks
  to authenticated;
grant select on public.profiles, public.settings to anon;

-- Write: only the cloud save and your devices (RLS: your own rows only).
grant insert, update on public.game_saves to authenticated;
grant insert, update, delete on public.devices to authenticated;

-- The server (Edge Functions, webhooks) uses the service role: full access.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- guest_merges, daily_starts: no player access at all (only the server functions use them).

-- ===== supabase/migrations/20261201000000_rank_names.sql =====
-- Ranks are now Bronze, Silver and Gold (were Pine, Oak, Walnut, Ebony, Gold Leaf).
alter table public.profiles alter column rank set default 'Bronze';
update public.profiles set rank = case rank
  when 'Pine' then 'Bronze'
  when 'Oak' then 'Bronze'
  when 'Walnut' then 'Silver'
  when 'Ebony' then 'Silver'
  when 'Gold Leaf' then 'Gold'
  else rank
end
where rank in ('Pine', 'Oak', 'Walnut', 'Ebony', 'Gold Leaf');

-- ===== supabase/migrations/20261201010000_league.sql =====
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


-- ===== supabase/migrations/20261202000000_league_open.sql =====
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

-- Daily check-ins (closed test, 2026-12-03): one row per player per day they opened the app, so
-- the tester grid (scripts/tester-grid.sql) shows who played on which day. Supabase only keeps a
-- session's latest refresh time, not a history, so this is the only day-by-day record.
--
-- No personal data: just the player's id and the day (UTC). Rows go when the account is deleted.

create table if not exists public.checkins (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  first_at timestamptz not null default now(),
  primary key (user_id, day)
);
-- Players never read or write it directly; only check_in() below adds rows.
alter table public.checkins enable row level security;
revoke all on public.checkins from anon, authenticated;
grant all on public.checkins to service_role;

-- Called by the app when it connects and whenever the player comes back to it. Records today for
-- the signed-in player (guest or account); calling it again the same day does nothing.
create or replace function public.check_in()
returns void
language sql security definer set search_path = '' as $$
  insert into public.checkins (user_id, day)
  select auth.uid(), (now() at time zone 'utc')::date
  where auth.uid() is not null
  on conflict (user_id, day) do nothing;
$$;
revoke execute on function public.check_in() from public, anon;
grant execute on function public.check_in() to authenticated;
