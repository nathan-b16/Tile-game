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
