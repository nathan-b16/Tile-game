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
