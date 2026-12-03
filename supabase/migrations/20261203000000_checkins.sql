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
